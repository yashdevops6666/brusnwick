require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(morgan('combined'));

// Simple in-memory rate limiting (use Azure API Management in prod)
const rateLimit = new Map();
const RATE_LIMIT_PER_MIN = 20;

function checkRateLimit(userId) {
  const key = `${userId}:${Math.floor(Date.now() / 60000)}`;
  const count = (rateLimit.get(key) || 0) + 1;
  rateLimit.set(key, count);
  // Cleanup old keys
  if (rateLimit.size > 10000) rateLimit.clear();
  return count <= RATE_LIMIT_PER_MIN;
}

const RAG_URL = process.env.RAG_URL || 'http://rag-service:3001';
const CHAT_URL = process.env.CHAT_URL || 'http://chat-service:3002';
const DOC_URL = process.env.DOC_URL || 'http://doc-intelligence:3003';

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'ai-gateway',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Route: Ask a question (RAG)
app.post('/ask', async (req, res) => {
  const { question, officeContext, userId = 'anonymous' } = req.body;
  if (!question) return res.status(400).json({ error: 'question is required' });
  if (!checkRateLimit(userId)) {
    return res.status(429).json({ error: 'Rate limit exceeded. Max 20 requests/minute.' });
  }
  try {
    const { default: fetch } = await import('node-fetch');
    const response = await fetch(`${RAG_URL}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, officeContext, userId })
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    console.error('Gateway /ask error:', err.message);
    res.status(502).json({ error: 'RAG service unavailable', details: err.message });
  }
});

// Route: Chat history
app.get('/chat/:userId', async (req, res) => {
  try {
    const { default: fetch } = await import('node-fetch');
    const response = await fetch(`${CHAT_URL}/chat/${req.params.userId}`);
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(502).json({ error: 'Chat service unavailable' });
  }
});

app.post('/chat', async (req, res) => {
  try {
    const { default: fetch } = await import('node-fetch');
    const response = await fetch(`${CHAT_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body)
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(502).json({ error: 'Chat service unavailable' });
  }
});

// Route: Document upload
app.post('/upload', async (req, res) => {
  try {
    const { default: fetch } = await import('node-fetch');
    const response = await fetch(`${DOC_URL}/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body)
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(502).json({ error: 'Document service unavailable' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`AI Gateway running on http://localhost:${PORT}`));
