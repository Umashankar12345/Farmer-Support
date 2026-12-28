const fs = require('fs');
const path = require('path');
const https = require('https');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

// The public endpoint for Indian Government eNAM / Agmarknet Mandi Prices
// Requires an API key from data.gov.in in production
const API_KEY = process.env.DATA_GOV_IN_API_KEY;
const API_URL = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${API_KEY}&format=json&limit=50`;

const DATA_DIR = path.join(__dirname, '../data');
const FILE_PATH = path.join(DATA_DIR, 'mandi_prices.json');

async function fetchMandiPrices() {
  console.log('Fetching live Mandi prices from data.gov.in (eNAM)...');

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!API_KEY || API_KEY === 'demo_key') {
    console.error('❌ DATA_GOV_IN_API_KEY is missing in backened/.env. Cannot fetch live Mandi prices.');
    process.exitCode = 1;
    return;
  }

  try {
    const req = https.get(API_URL, { timeout: 10000 }, (res) => {
      if (res.statusCode && res.statusCode >= 400) {
        console.error(`❌ data.gov.in API returned HTTP ${res.statusCode}`);
        process.exitCode = 1;
        return;
      }
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          const cachedPayload = {
            lastUpdated: new Date().toISOString(),
            records: parsed.records || []
          };
          fs.writeFileSync(FILE_PATH, JSON.stringify(cachedPayload, null, 2));
          console.log(`Successfully saved LIVE Mandi prices (${cachedPayload.records.length} records) to ${FILE_PATH}`);
        } catch (e) {
          console.error('Failed to parse API response', e);
          process.exitCode = 1;
        }
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error('Request to data.gov.in timed out'));
    });
    req.on('error', (err) => {
      console.error('Error fetching data:', err.message);
      process.exitCode = 1;
    });

  } catch (error) {
    console.error('Failed to update Mandi prices:', error);
  }
}

fetchMandiPrices();
