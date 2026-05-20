require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const Anthropic = require('@anthropic-ai/sdk');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(morgan('combined'));

// Anthropic Claude client
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY
});

// Azure AI Search (optional)
let searchClient = null;
if (process.env.SEARCH_ENDPOINT && process.env.SEARCH_API_KEY) {
  try {
    const { AzureKeyCredential, SearchClient } = require('@azure/search-documents');
    searchClient = new SearchClient(
      process.env.SEARCH_ENDPOINT,
      process.env.SEARCH_INDEX || 'brunswick-docs',
      new AzureKeyCredential(process.env.SEARCH_API_KEY)
    );
    console.log('Azure AI Search connected');
  } catch (e) {
    console.warn('AI Search not available:', e.message);
  }
}

// In-memory document store (fallback when AI Search not configured)
const inMemoryDocs = [];

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'rag-service',
    model: 'claude-sonnet-4-6',
    searchConnected: !!searchClient,
    inMemoryDocs: inMemoryDocs.length,
    anthropicConfigured: !!process.env.ANTHROPIC_API_KEY
  });
});

// Simple keyword search on in-memory docs
function searchInMemory(question, officeContext) {
  if (inMemoryDocs.length === 0) return [];
  const keywords = question.toLowerCase().split(' ').filter(w => w.length > 3);
  return inMemoryDocs
    .filter(doc => !officeContext || officeContext === 'Global' || doc.office === officeContext || doc.office === 'Global')
    .map(doc => {
      const text = (doc.title + ' ' + doc.content).toLowerCase();
      const score = keywords.reduce((s, kw) => s + (text.includes(kw) ? 1 : 0), 0);
      return { ...doc, score };
    })
    .filter(doc => doc.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

// Search documents - Azure AI Search or in-memory fallback
async function searchDocuments(question, officeContext) {
  if (searchClient) {
    try {
      const filterExpr = officeContext && officeContext !== 'Global'
        ? `office eq '${officeContext}' or office eq 'Global'` : null;
      const results = await searchClient.search(question, {
        select: ['id', 'title', 'content', 'office', 'documentType'],
        filter: filterExpr,
        top: 5
      });
      const docs = [];
      for await (const result of results.results) docs.push(result.document);
      if (docs.length > 0) return docs;
    } catch (err) {
      console.warn('AI Search error, falling back to in-memory:', err.message);
    }
  }
  return searchInMemory(question, officeContext);
}

// Main RAG endpoint — powered by Claude
app.post('/ask', async (req, res) => {
  const { question, officeContext = 'Global', userId = 'anonymous' } = req.body;
  if (!question) return res.status(400).json({ error: 'question is required' });
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: 'ANTHROPIC_API_KEY not set in .env file' });
  }

  try {
    console.log(`[RAG] ${userId} (${officeContext}): ${question.substring(0, 80)}`);

    // Step 1: Retrieve relevant documents
    const docs = await searchDocuments(question, officeContext);
    const context = docs.length > 0
      ? docs.map(d => `[Document: ${d.title}]\n${d.content}`).join('\n\n---\n\n')
      : 'No specific documents found in the knowledge base for this query.';

    // Step 2: Ask Claude
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: `You are Brunswick Group's internal AI assistant — a confidential tool for Brunswick staff only.
Brunswick is a global strategic advisory firm helping companies navigate high-stakes issues, founded in 1987 in London, operating across 27 offices worldwide.

Your rules:
- Answer using ONLY the provided document context when available
- If the context does not contain enough information, clearly say "I don't have enough information in the knowledge base to fully answer this"
- Be concise, professional, and precise — like a senior Brunswick advisor
- Never invent facts, client names, or financial figures not present in the documents
- Keep responses structured and easy to scan
- Current office context: ${officeContext}`,
      messages: [
        {
          role: 'user',
          content: `Context from Brunswick knowledge base:\n\n${context}\n\n---\n\nQuestion: ${question}`
        }
      ]
    });

    const answer = message.content[0].text;
    const tokensUsed = message.usage.input_tokens + message.usage.output_tokens;

    console.log(`[RAG] Answer ready. Tokens used: ${tokensUsed}, Docs found: ${docs.length}`);

    res.json({
      answer,
      sourceDocs: docs.length,
      sources: docs.map(d => ({ title: d.title, office: d.office })),
      officeContext,
      tokensUsed,
      model: 'claude-sonnet-4-6',
      timestamp: new Date().toISOString()
    });

  } catch (err) {
    console.error('[RAG] Error:', err.message);
    if (err.status === 401) return res.status(401).json({ error: 'Invalid Anthropic API key. Check ANTHROPIC_API_KEY in .env' });
    if (err.status === 429) return res.status(429).json({ error: 'Rate limit reached. Please wait a moment and retry.' });
    if (err.status === 529) return res.status(503).json({ error: 'Anthropic API overloaded. Please retry in a few seconds.' });
    res.status(500).json({ error: 'RAG processing failed', details: err.message });
  }
});

// Index a document into memory or Azure AI Search
app.post('/index', async (req, res) => {
  const { id, title, content, office = 'Global', documentType = 'general' } = req.body;
  if (!title || !content) return res.status(400).json({ error: 'title and content are required' });

  // Try Azure AI Search first
  if (searchClient) {
    try {
      await searchClient.uploadDocuments([{
        id: id || `doc-${Date.now()}`,
        title,
        content: content.substring(0, 32000),
        office,
        documentType,
        indexedAt: new Date().toISOString()
      }]);
      return res.json({ success: true, storage: 'azure-search', message: `"${title}" indexed in Azure AI Search` });
    } catch (err) {
      console.warn('AI Search indexing failed, using memory:', err.message);
    }
  }

  // In-memory fallback
  const existing = inMemoryDocs.findIndex(d => d.id === id);
  const doc = { id: id || `doc-${Date.now()}`, title, content, office, documentType, indexedAt: new Date().toISOString() };
  if (existing >= 0) inMemoryDocs[existing] = doc;
  else inMemoryDocs.push(doc);

  console.log(`[INDEX] "${title}" stored in memory. Total docs: ${inMemoryDocs.length}`);
  res.json({
    success: true,
    storage: 'in-memory',
    totalDocs: inMemoryDocs.length,
    message: `"${title}" indexed in memory. Note: restarts will clear in-memory docs.`
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`RAG Service (Claude claude-sonnet-4-6) on http://localhost:${PORT}`));

