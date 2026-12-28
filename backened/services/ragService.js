const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const KNOWLEDGE_DIR = path.join(__dirname, '../knowledge');
const PYTHON_RAG_SCRIPT = path.join(__dirname, '../rag/rag_engine.py');
const VENV_PYTHON = path.join(__dirname, '../rag/.venv/Scripts/python.exe');
const PYTHON_BIN = fs.existsSync(VENV_PYTHON) ? VENV_PYTHON : 'python';

let cachedChunks = null;

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

function chunkText(text, wordsPerChunk = 140, overlap = 30) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const chunks = [];
  const step = Math.max(1, wordsPerChunk - overlap);
  for (let i = 0; i < words.length; i += step) {
    const chunk = words.slice(i, i + wordsPerChunk).join(' ').trim();
    if (chunk) chunks.push(chunk);
  }
  return chunks;
}

function loadKnowledgeChunks() {
  if (cachedChunks) return cachedChunks;
  if (!fs.existsSync(KNOWLEDGE_DIR)) {
    cachedChunks = [];
    return cachedChunks;
  }

  const files = fs.readdirSync(KNOWLEDGE_DIR).filter((f) => f.endsWith('.txt'));
  const chunks = [];

  for (const file of files) {
    const fullPath = path.join(KNOWLEDGE_DIR, file);
    const raw = fs.readFileSync(fullPath, 'utf-8');
    const lines = raw.split(/\r?\n/);
    const titleLine = lines.find((l) => l.startsWith('Title:')) || file;
    const sourceLine = lines.find((l) => l.startsWith('Source:')) || 'Local Knowledge Base';
    const title = titleLine.replace(/^Title:\s*/i, '').trim();
    const source = sourceLine.replace(/^Source:\s*/i, '').trim();

    chunkText(raw).forEach((content, idx) => {
      const tokens = tokenize(content);
      const tf = {};
      tokens.forEach((t) => {
        tf[t] = (tf[t] || 0) + 1;
      });
      chunks.push({
        id: `${file}#${idx}`,
        file,
        title,
        source,
        content,
        tf,
        tokenCount: tokens.length || 1,
      });
    });
  }

  cachedChunks = chunks;
  return cachedChunks;
}

function queryPythonFaiss(query, topK = 3) {
  return new Promise((resolve) => {
    execFile(
      PYTHON_BIN,
      [PYTHON_RAG_SCRIPT, 'query', query, '--top-k', String(topK)],
      { timeout: 60000 },
      (err, stdout) => {
        if (err || !stdout) return resolve(null);
        try {
          const parsed = JSON.parse(stdout);
          resolve(Array.isArray(parsed.results) ? parsed.results : null);
        } catch {
          resolve(null);
        }
      }
    );
  });
}

/**
 * Retrieve top-k relevant agricultural knowledge chunks for a query.
 * Uses Python FAISS + SentenceTransformers if USE_PYTHON_FAISS=true,
 * otherwise uses the built-in Node TF-IDF cosine similarity retriever.
 */
async function retrieveContext(query, topK = 3) {
  if (!query || !String(query).trim()) return [];

  if (process.env.USE_PYTHON_FAISS === 'true') {
    const pyResults = await queryPythonFaiss(query, topK);
    if (pyResults && pyResults.length > 0) {
      return pyResults.filter((r) => r.score >= 0.25);
    }
  }

  const chunks = loadKnowledgeChunks();
  if (chunks.length === 0) return [];

  const qTokens = tokenize(query);
  if (qTokens.length === 0) return [];

  const docCount = chunks.length;
  const df = {};
  chunks.forEach((c) => {
    Object.keys(c.tf).forEach((term) => {
      df[term] = (df[term] || 0) + 1;
    });
  });

  const qTf = {};
  qTokens.forEach((t) => {
    qTf[t] = (qTf[t] || 0) + 1;
  });

  const scored = chunks.map((chunk) => {
    let dot = 0;
    let qNorm = 0;
    let dNorm = 0;

    for (const [term, count] of Object.entries(qTf)) {
      const idf = Math.log((docCount + 1) / ((df[term] || 0) + 1)) + 1;
      const qw = (count / qTokens.length) * idf;
      qNorm += qw * qw;
      if (chunk.tf[term]) {
        const dw = (chunk.tf[term] / chunk.tokenCount) * idf;
        dot += qw * dw;
      }
    }

    for (const [term, count] of Object.entries(chunk.tf)) {
      const idf = Math.log((docCount + 1) / ((df[term] || 0) + 1)) + 1;
      const dw = (count / chunk.tokenCount) * idf;
      dNorm += dw * dw;
    }

    const denom = Math.sqrt(qNorm) * Math.sqrt(dNorm);
    const score = denom > 0 ? dot / denom : 0;
    return {
      title: chunk.title,
      source: `${chunk.source} (${chunk.file})`,
      content: chunk.content,
      score: Number(score.toFixed(4)),
    };
  });

  return scored
    .filter((item) => item.score >= 0.08)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

function clearRagCache() {
  cachedChunks = null;
}

module.exports = { retrieveContext, clearRagCache };
