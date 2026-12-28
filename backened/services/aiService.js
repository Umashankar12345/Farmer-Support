const fs = require('fs');
const axios = require('axios');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const Groq = require('groq-sdk');

const DEFAULT_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 15000);

const LANGUAGE_NAMES = {
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  pa: 'Punjabi (ਪੰਜਾਬੀ)',
};

function isConfiguredKey(val) {
  return Boolean(val && !String(val).includes('placeholder') && String(val).trim().length > 8);
}

function getProviderOrder() {
  const configured = process.env.AI_PROVIDER_ORDER;
  if (configured) {
    return configured.split(',').map((p) => p.trim().toLowerCase()).filter(Boolean);
  }
  return ['gemini', 'groq', 'openai'];
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`${label} request timed out after ${ms}ms`)), ms)
    ),
  ]);
}

function buildAgriSystemPrompt({ location, language, farmContext, retrievedDocs }) {
  const langLabel = LANGUAGE_NAMES[language] || 'English';
  const contextBlock =
    retrievedDocs && retrievedDocs.length > 0
      ? retrievedDocs
          .map((d, i) => `[Doc ${i + 1} | ${d.source} | score=${d.score}]\n${d.content}`)
          .join('\n\n')
      : 'No matching verified local knowledge document was found for this query.';

  return [
    `You are Digital Krishi Officer, an agricultural advisory assistant for Indian farmers (${location || 'India'}).`,
    `Respond in ${langLabel} using clear, farmer-friendly language.`,
    `Guidelines:`,
    `1. Prioritize the Verified Agricultural Knowledge Context below when relevant, and cite the source name.`,
    `2. Clearly distinguish verified document guidance from general AI suggestions.`,
    `3. Do NOT invent chemical pesticide dosages, fertilizer quantities, or government scheme benefit amounts; recommend consulting the local Krishi Vigyan Kendra (KVK) or Agriculture Officer for exact field dosages.`,
    `4. Keep answers practical, structured, and concise.`,
    farmContext ? `Farm Context: ${JSON.stringify(farmContext)}` : '',
    `\n--- Verified Agricultural Knowledge Context ---\n${contextBlock}`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function callGeminiText({ systemPrompt, query, chatHistory = [] }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!isConfiguredKey(apiKey)) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const modelName = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const model = genAI.getGenerativeModel({
    model: modelName,
    systemInstruction: systemPrompt,
  });

  const history = [];
  for (const msg of chatHistory) {
    if (!msg?.text || msg.role === 'system') continue;
    const role = msg.role === 'user' ? 'user' : 'model';
    if (history.length === 0 && role !== 'user') continue;
    if (history.length > 0 && history[history.length - 1].role === role) {
      history[history.length - 1] = { role, parts: [{ text: msg.text }] };
    } else {
      history.push({ role, parts: [{ text: msg.text }] });
    }
  }
  if (history.length > 0 && history[history.length - 1].role === 'user') {
    history.pop();
  }

  const chat = model.startChat({ history });
  const result = await withTimeout(chat.sendMessage(query), DEFAULT_TIMEOUT_MS, 'Gemini');
  return result.response.text();
}

async function callGroqText({ systemPrompt, query, chatHistory = [] }) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!isConfiguredKey(apiKey)) {
    throw new Error('GROQ_API_KEY is not configured');
  }

  const groq = new Groq({ apiKey });
  const messages = [{ role: 'system', content: systemPrompt }];
  for (const msg of chatHistory) {
    if (!msg?.text || msg.role === 'system') continue;
    messages.push({
      role: msg.role === 'user' ? 'user' : 'assistant',
      content: msg.text,
    });
  }
  messages.push({ role: 'user', content: query });

  const completion = await withTimeout(
    groq.chat.completions.create({
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      messages,
      temperature: 0.4,
      max_tokens: 900,
    }),
    DEFAULT_TIMEOUT_MS,
    'Groq'
  );
  return completion.choices?.[0]?.message?.content || '';
}

async function callOpenAIText({ systemPrompt, query, chatHistory = [] }) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!isConfiguredKey(apiKey)) {
    throw new Error('OPENAI_API_KEY is not configured');
  }

  const messages = [{ role: 'system', content: systemPrompt }];
  for (const msg of chatHistory) {
    if (!msg?.text || msg.role === 'system') continue;
    messages.push({
      role: msg.role === 'user' ? 'user' : 'assistant',
      content: msg.text,
    });
  }
  messages.push({ role: 'user', content: query });

  const response = await axios.post(
    'https://api.openai.com/v1/chat/completions',
    {
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages,
      temperature: 0.4,
    },
    {
      headers: { Authorization: `Bearer ${apiKey}` },
      timeout: DEFAULT_TIMEOUT_MS,
    }
  );
  return response.data?.choices?.[0]?.message?.content || '';
}

/**
 * Generate an agricultural AI response using configured providers with fallback.
 * Never returns fake responses when all providers fail.
 */
async function generateAgriResponse({ query, farmContext, language = 'en', chatHistory = [], retrievedDocs = [] }) {
  const systemPrompt = buildAgriSystemPrompt({
    location: farmContext?.location,
    language,
    farmContext,
    retrievedDocs,
  });

  const providers = getProviderOrder();
  const errors = [];

  for (const provider of providers) {
    try {
      let text = '';
      if (provider === 'gemini') {
        text = await callGeminiText({ systemPrompt, query, chatHistory });
      } else if (provider === 'groq') {
        text = await callGroqText({ systemPrompt, query, chatHistory });
      } else if (provider === 'openai') {
        text = await callOpenAIText({ systemPrompt, query, chatHistory });
      } else {
        continue;
      }

      if (text && text.trim()) {
        return {
          text: text.trim(),
          provider,
          sources: retrievedDocs.map((d) => d.source),
        };
      }
    } catch (err) {
      const status = err?.status || err?.response?.status;
      const msg = status === 429 ? `${provider} rate limit exceeded` : `${provider}: ${err.message}`;
      errors.push(msg);
      console.warn(`[aiService] Provider failed -> ${msg}`);
    }
  }

  const error = new Error(
    errors.length > 0
      ? `All configured AI providers failed (${errors.join('; ')})`
      : 'No AI provider is configured on the server'
  );
  error.statusCode = 503;
  error.details = errors;
  throw error;
}

function parseJsonObject(raw) {
  const cleaned = String(raw || '')
    .replace(/```json\s*/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('Vision provider did not return valid JSON');
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

/**
 * Analyze a crop leaf/plant image using a real vision-capable AI provider.
 */
async function analyzeCropImage({ imagePath, mimeType = 'image/jpeg', cropType = 'Unknown', notes = '' }) {
  const base64Data = fs.readFileSync(imagePath).toString('base64');
  const prompt = [
    `Analyze this crop image (Crop type: ${cropType}${notes ? `, Notes: ${notes}` : ''}).`,
    `Return ONLY valid JSON with these exact keys:`,
    `{`,
    `  "diseaseName": "Most likely condition or 'Healthy / Inconclusive'",`,
    `  "visibleSymptoms": ["symptom 1", "symptom 2"],`,
    `  "confidence": 0-100,`,
    `  "uncertainty": "Explain what could be confused or why image quality/context limits certainty",`,
    `  "severity": "Low" | "Moderate" | "High",`,
    `  "safeNextSteps": ["non-destructive cultural step 1", "consult local KVK/agronomist before chemical spray"],`,
    `  "expertConfirmationRecommended": true | false`,
    `}`,
    `Do not invent exact chemical dosages.`,
  ].join('\n');

  const errors = [];

  // 1. Gemini Vision
  if (isConfiguredKey(process.env.GEMINI_API_KEY)) {
    try {
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const model = genAI.getGenerativeModel({ model: process.env.GEMINI_VISION_MODEL || 'gemini-3.5-flash-lite' });
      const result = await withTimeout(
        model.generateContent([
          prompt,
          { inlineData: { data: base64Data, mimeType } },
        ]),
        DEFAULT_TIMEOUT_MS,
        'Gemini Vision'
      );
      const parsed = parseJsonObject(result.response.text());
      return { ...parsed, provider: 'gemini' };
    } catch (err) {
      errors.push(`gemini-vision: ${err.message}`);
    }
  }

  // 2. Groq Vision
  if (isConfiguredKey(process.env.GROQ_API_KEY)) {
    try {
      const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
      const completion = await withTimeout(
        groq.chat.completions.create({
          model: process.env.GROQ_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct',
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Data}` } },
              ],
            },
          ],
          temperature: 0.2,
          max_tokens: 700,
        }),
        DEFAULT_TIMEOUT_MS,
        'Groq Vision'
      );
      const parsed = parseJsonObject(completion.choices?.[0]?.message?.content);
      return { ...parsed, provider: 'groq' };
    } catch (err) {
      errors.push(`groq-vision: ${err.message}`);
    }
  }

  // 3. OpenAI Vision
  if (isConfiguredKey(process.env.OPENAI_API_KEY)) {
    try {
      const response = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
          model: process.env.OPENAI_VISION_MODEL || 'gpt-4o-mini',
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Data}` } },
              ],
            },
          ],
          max_tokens: 700,
        },
        {
          headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
          timeout: DEFAULT_TIMEOUT_MS,
        }
      );
      const parsed = parseJsonObject(response.data?.choices?.[0]?.message?.content);
      return { ...parsed, provider: 'openai' };
    } catch (err) {
      errors.push(`openai-vision: ${err.message}`);
    }
  }

  const error = new Error(
    errors.length > 0
      ? `Vision AI providers failed (${errors.join('; ')})`
      : 'No vision-capable AI provider is configured (GEMINI_API_KEY, GROQ_API_KEY, or OPENAI_API_KEY)'
  );
  error.statusCode = 503;
  throw error;
}

module.exports = {
  generateAgriResponse,
  analyzeCropImage,
};
