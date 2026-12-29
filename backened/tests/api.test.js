const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:5001';
const { retrieveContext } = require('../services/ragService');
const { generateAgriResponse, analyzeCropImage } = require('../services/aiService');
const { createDiagnosisRouter } = require('../routes/diagnosisRoutes');

async function req(endpoint, options = {}) {
  const res = await fetch(`${BASE_URL}${endpoint}`, options);
  const contentType = res.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, body };
}

let userAToken = '';
let userBToken = '';
let userAFarmId = '';
let userAExpenseId = '';

test('1. Health & Auth: Signup, Duplicate 400, Login 200, Bad Password 401', async () => {
  const h = await req('/health');
  assert.equal(h.status, 200);
  assert.equal(h.body.status, 'Operational');

  const ts = Date.now();
  const emailA = `testA_${ts}@farmer.support`;
  const emailB = `testB_${ts}@farmer.support`;

  const sA = await req('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ firstName: 'Farmer', lastName: 'A', email: emailA, password: 'Password123!' }),
  });
  assert.equal(sA.status, 201);
  assert.ok(sA.body.token);
  userAToken = sA.body.token;

  const dup = await req('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ firstName: 'Farmer', lastName: 'A', email: emailA, password: 'Password123!' }),
  });
  assert.equal(dup.status, 400);

  const badLogin = await req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: emailA, password: 'WrongPassword!' }),
  });
  assert.equal(badLogin.status, 401);

  const sB = await req('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ firstName: 'Farmer', lastName: 'B', email: emailB, password: 'Password123!' }),
  });
  assert.equal(sB.status, 201);
  userBToken = sB.body.token;
});

test('2. RAG Retrieval & Real AI Inference (Gemini + Groq)', async () => {
  const docs = await retrieveContext('wheat yellow rust irrigation', 2);
  assert.ok(docs.length > 0);
  assert.ok(docs[0].source.includes('rabi_crops_wheat_mustard.txt'));

  const aiRes = await req('/api/query/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ query: 'How to manage wheat yellow rust?', language: 'en' }),
  });
  assert.equal(aiRes.status, 200);
  assert.equal(aiRes.body.success, true);
  assert.ok(['gemini', 'groq'].includes(aiRes.body.provider));
  assert.equal(aiRes.body.ragUsed, true);

  const prevOrder = process.env.AI_PROVIDER_ORDER;
  process.env.AI_PROVIDER_ORDER = 'groq';
  try {
    const groqRes = await generateAgriResponse({ query: 'Best time to irrigate wheat?', language: 'en' });
    assert.equal(groqRes.provider, 'groq');
    assert.ok(groqRes.text.length > 20);
  } finally {
    process.env.AI_PROVIDER_ORDER = prevOrder || '';
  }
});

const express = require('express');
const http = require('node:http');
const { createMarketRouter } = require('../routes/marketRoutes');

test('3. Live Weather & Deterministic Mandi Market States (Live, Cached Stale, Unavailable 503)', async () => {
  const w = await req('/api/weather?lat=28.61&lon=77.20');
  assert.equal(w.status, 200);
  assert.equal(w.body.success, true);
  assert.ok(w.body.current.temperature);
  assert.notEqual(w.body.location, 'Alwar (Offline Mode)');

  const wf = await req('/api/weather/forecast?location=Rajasthan');
  assert.equal(wf.status, 200);
  assert.equal(wf.body.daily.length, 7);

  // Deterministic Mandi tests using mocked fetcher on an isolated Express server
  let shouldFail = false;
  const app = express();
  app.use('/api/market', createMarketRouter(async () => {
    if (shouldFail) throw new Error('ETIMEDOUT');
    return [
      {
        commodity: 'Wheat',
        variety: 'Kalyan',
        state: 'Rajasthan',
        district: 'Alwar',
        market: 'Alwar Mandi',
        min_price: '2350',
        max_price: '2480',
        modal_price: '2420',
        arrival_date: '29/12/2026',
      },
    ];
  }));

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    // 3a. No cached data + provider failure -> 503 UNAVAILABLE
    const appColdFail = express();
    appColdFail.use('/api/market', createMarketRouter(async () => {
      throw new Error('Provider down');
    }));
    const coldServer = http.createServer(appColdFail);
    await new Promise((resolve) => coldServer.listen(0, resolve));
    const coldRes = await fetch(`http://127.0.0.1:${coldServer.address().port}/api/market/prices`);
    const coldBody = await coldRes.json();
    await new Promise((resolve) => coldServer.close(resolve));
    assert.equal(coldRes.status, 503);
    assert.equal(coldBody.success, false);
    assert.equal(coldBody.dataSource, 'UNAVAILABLE');
    assert.equal(coldBody.stale, true);

    // 3b. Live API response -> 200, stale === false
    shouldFail = false;
    const liveRes = await fetch(`http://127.0.0.1:${port}/api/market/prices`);
    const liveBody = await liveRes.json();
    assert.equal(liveRes.status, 200);
    assert.equal(liveBody.success, true);
    assert.equal(liveBody.stale, false);
    assert.equal(liveBody.dataSource, 'LIVE_API');
    assert.equal(liveBody.prices[0].crop, 'Wheat');

    // 3c. Cached response after timeout -> 200, stale === true
    shouldFail = true;
    const staleRes = await fetch(`http://127.0.0.1:${port}/api/market/prices`);
    const staleBody = await staleRes.json();
    assert.equal(staleRes.status, 200);
    assert.equal(staleBody.success, true);
    assert.equal(staleBody.stale, true);
    assert.equal(staleBody.dataSource, 'CACHED_API');
    assert.equal(staleBody.lastUpdated, liveBody.lastUpdated);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('3b (Optional Live). Real data.gov.in Mandi API integration', { skip: process.env.RUN_LIVE_MANDI_TEST !== 'true' }, async () => {
  const m = await req('/api/market/prices');
  assert.equal(m.status, 200);
  assert.equal(m.body.success, true);
  assert.equal(m.body.stale, false);
  assert.ok(m.body.prices.length > 0);
});

test('4. Expenses CRUD & Cross-User Data Isolation', async () => {
  const unauth = await req('/api/expenses');
  assert.equal(unauth.status, 401);

  const created = await req('/api/expenses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ category: 'Seeds', amount: 1500, notes: 'User A seeds' }),
  });
  assert.equal(created.status, 201);
  userAExpenseId = created.body.expense._id;

  // User B must NOT be able to update or delete User A's expense
  const crossUpdate = await req(`/api/expenses/${userAExpenseId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userBToken}` },
    body: JSON.stringify({ amount: 9999 }),
  });
  assert.equal(crossUpdate.status, 404);

  const crossDelete = await req(`/api/expenses/${userAExpenseId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${userBToken}` },
  });
  assert.equal(crossDelete.status, 404);

  const delA = await req(`/api/expenses/${userAExpenseId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(delA.status, 200);
});

test('5. Satellite NDVI Validation, Cross-User Isolation & Missing Key 503', async () => {
  const fld = await req('/api/fields/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ name: 'Test Plot', crop: 'Wheat', acres: 4, sowingDate: '2026-11-10' }),
  });
  assert.equal(fld.status, 201);
  userAFarmId = fld.body.field._id;

  const badId = await req('/api/satellite/ndvi/not-an-objectid', {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(badId.status, 400);

  const badRange = await req(`/api/satellite/ndvi/${userAFarmId}?start=2000&end=1000`, {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(badRange.status, 400);

  // User B trying to access User A's farm
  const crossFarm = await req(`/api/satellite/ndvi/${userAFarmId}`, {
    headers: { Authorization: `Bearer ${userBToken}` },
  });
  assert.equal(crossFarm.status, 404);

  const noPoly = await req(`/api/satellite/ndvi/${userAFarmId}`, {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(noPoly.status, 400);

  const polyReg = await req('/api/satellite/polygons', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({
      farmId: userAFarmId,
      coordinates: [[[76.61, 27.55], [76.62, 27.55], [76.62, 27.56], [76.61, 27.56], [76.61, 27.55]]],
    }),
  });
  if (process.env.AGROMONITORING_API_KEY) {
    assert.ok([201, 422].includes(polyReg.status), `Expected 201 or 422, got ${polyReg.status}: ${JSON.stringify(polyReg.body)}`);
    if (polyReg.status === 422) {
      assert.equal(polyReg.body.success, false);
      assert.match(String(polyReg.body.error || ''), /422/);
    }
  } else {
    assert.equal(polyReg.status, 503);
  }
});

test('6. Offline Sync Deduplication, Upload Validation & API 404 JSON', async () => {
  const unauthSync = await req('/api/sync/offline-log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientSyncId: 'x1', actionType: 'note' }),
  });
  assert.equal(unauthSync.status, 401);

  const syncId = `sync_${Date.now()}`;
  const s1 = await req('/api/sync/offline-log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ clientSyncId: syncId, actionType: 'field_note', payload: { text: 'ok' } }),
  });
  assert.equal(s1.status, 200);
  assert.equal(s1.body.syncedCount, 1);
  assert.equal(s1.body.duplicateCount, 0);

  const s2 = await req('/api/sync/offline-log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ clientSyncId: syncId, actionType: 'field_note', payload: { text: 'ok' } }),
  });
  assert.equal(s2.status, 200);
  assert.equal(s2.body.syncedCount, 0);
  assert.equal(s2.body.duplicateCount, 1);

  const diagNoFile = await req('/api/diagnosis/analyze', {
    method: 'POST',
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(diagNoFile.status, 400);

  const notFound = await req('/api/this-route-does-not-exist');
  assert.equal(notFound.status, 404);
  assert.equal(notFound.body.error, 'API endpoint not found');
});

test('7. Real Reverse Geocode, Dashboard, Analytics, PestAlerts RBAC & Vision Diagnosis', async () => {
  const badGeo = await req('/api/location/reverse?lat=999&lng=77');
  assert.equal(badGeo.status, 400);

  const geo = await req('/api/location/reverse?lat=28.6139&lng=77.2090');
  assert.equal(geo.status, 200);
  assert.equal(geo.body.dataSource, 'LIVE_API');
  assert.ok(geo.body.state);

  const dash = await req('/api/dashboard/data', {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(dash.status, 200);
  assert.equal(dash.body.data.weatherSource, 'LIVE_API');
  assert.notEqual(dash.body.data.weather.location, 'Kochi');

  const analytics = await req('/api/analytics/dashboard', {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(analytics.status, 200);
  assert.equal(analytics.body.dataSource, 'DATABASE');
  assert.ok(analytics.body.metrics.totalUsers >= 2);

  // PestAlerts RBAC: 401 without JWT, 403 for Farmer role
  const pestNoAuth = await req('/api/pest-alerts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Test', region: 'Punjab' }),
  });
  assert.equal(pestNoAuth.status, 401);

  const pestFarmer = await req('/api/pest-alerts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ title: 'Test', region: 'Punjab' }),
  });
  assert.equal(pestFarmer.status, 403);

  // Real Vision inference check (accepts 200 or 503 if Gemini Vision is rate-limited)
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );
  const form = new FormData();
  form.append('image', new Blob([pngBytes], { type: 'image/png' }), 'leaf.png');
  form.append('cropType', 'Wheat');
  const diagRes = await fetch(`${BASE_URL}/api/diagnosis/analyze`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${userAToken}` },
    body: form,
  });
  const diagBody = await diagRes.json();
  assert.ok([200, 503].includes(diagRes.status));
  if (diagRes.status === 200) {
    assert.equal(diagBody.success, true);
    assert.ok(diagBody.providerUsed);
  } else {
    assert.equal(diagBody.success, false);
    assert.ok(diagBody.errorCode);
  }

  const roiEmpty = await req('/api/financials/roi/demo');
  assert.equal(roiEmpty.status, 200);
  assert.equal(roiEmpty.body.hasFields, false);
  assert.equal(roiEmpty.body.cropBreakdown.length, 0);

  const schemes = await req('/api/schemes', {
    headers: { Authorization: `Bearer ${userAToken}` },
  });
  assert.equal(schemes.status, 200);
  assert.equal(schemes.body.dataSource, 'STATIC_REFERENCE');

  const yieldBaseline = await req('/api/yield/prediction?cropName=Wheat&area=2.5');
  assert.equal(yieldBaseline.status, 200);
  assert.equal(yieldBaseline.body.dataSource, 'STATIC_REFERENCE');
  assert.equal(yieldBaseline.body.farmerPredictionAvailable, false);
  assert.equal(yieldBaseline.body.data.predictedTotalYield, null);
});

test('8. Deterministic Vision Diagnosis Retries, 429, Invalid Image 400 & Provider Failure 503', async () => {
  const noSleep = async () => {};
  const sampleBuf = Buffer.from('fake-png-bytes');

  // 8a. Gemini succeeds on first attempt
  const ok1 = await analyzeCropImage({
    imageBuffer: sampleBuf,
    mimeType: 'image/png',
    sleepFn: noSleep,
    customProviders: {
      gemini: async () => ({ diseaseName: 'Yellow Rust', confidence: 88, severity: 'Moderate', safeNextSteps: ['Consult KVK'] }),
    },
  });
  assert.equal(ok1.providerUsed, 'gemini');
  assert.equal(ok1.retryCount, 0);
  assert.equal(ok1.dataSource, 'AI_GENERATED');

  // 8b. Gemini returns 503 then succeeds on retry
  let calls503 = 0;
  const okRetry = await analyzeCropImage({
    imageBuffer: sampleBuf,
    mimeType: 'image/png',
    sleepFn: noSleep,
    customProviders: {
      gemini: async () => {
        calls503 += 1;
        if (calls503 === 1) {
          const e = new Error('Service Unavailable');
          e.status = 503;
          throw e;
        }
        return { diseaseName: 'Leaf Blight', confidence: 80, severity: 'Low', safeNextSteps: ['Remove infected leaves'] };
      },
    },
  });
  assert.equal(okRetry.providerUsed, 'gemini');
  assert.equal(okRetry.retryCount, 1);

  // 8c. Gemini returns 503 on all 3 attempts -> honest 503
  let all503Calls = 0;
  await assert.rejects(
    () =>
      analyzeCropImage({
        imageBuffer: sampleBuf,
        mimeType: 'image/png',
        sleepFn: noSleep,
        customProviders: {
          gemini: async () => {
            all503Calls += 1;
            const e = new Error('Upstream 503');
            e.status = 503;
            throw e;
          },
        },
      }),
    (err) => err.statusCode === 503 && err.retryCount === 2 && all503Calls === 3
  );

  // 8d. Gemini returns 429 -> retries with Retry-After and fails honestly if exhausted
  let calls429 = 0;
  await assert.rejects(
    () =>
      analyzeCropImage({
        imageBuffer: sampleBuf,
        mimeType: 'image/png',
        sleepFn: noSleep,
        customProviders: {
          gemini: async () => {
            calls429 += 1;
            const e = new Error('Rate Limit');
            e.status = 429;
            e.headers = { 'retry-after': '1' };
            throw e;
          },
        },
      }),
    (err) => err.statusCode === 503 && calls429 === 3
  );

  // 8e. Invalid image MIME returns 400 without retry via diagnosis router
  const diagApp = express();
  diagApp.use('/api/diagnosis', createDiagnosisRouter(async () => {
    throw new Error('Should not be called on invalid image');
  }, { saveHistory: false }));
  const diagServer = http.createServer(diagApp);
  await new Promise((r) => diagServer.listen(0, r));
  try {
    const badForm = new FormData();
    badForm.append('image', new Blob([Buffer.from('not-an-image')], { type: 'text/plain' }), 'notes.txt');
    const badRes = await fetch(`http://127.0.0.1:${diagServer.address().port}/api/diagnosis/analyze`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` },
      body: badForm,
    });
    const badBody = await badRes.json();
    assert.equal(badRes.status, 400);
    assert.equal(badBody.errorCode, 'INVALID_IMAGE_UPLOAD');
  } finally {
    await new Promise((r) => diagServer.close(r));
  }
});
