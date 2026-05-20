require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const app = express();
app.use(cors());
app.use(express.json());
app.use(morgan('combined'));

// In-memory store as fallback when Cosmos not configured
const inMemoryStore = new Map();

// Try to connect to Cosmos DB
let container = null;
async function initCosmos() {
  if (!process.env.COSMOS_ENDPOINT || !process.env.COSMOS_KEY) {
    console.log('Cosmos DB not configured - using in-memory storage');
    return;
  }
  try {
    const { CosmosClient } = require('@azure/cosmos');
    const client = new CosmosClient({
      endpoint: process.env.COSMOS_ENDPOINT,
      key: process.env.COSMOS_KEY
    });
    const { database } = await client.databases.createIfNotExists({ id: 'brunswick-ai' });
    const { container: c } = await database.containers.createIfNotExists({
      id: 'chat-history',
      partitionKey: { paths: ['/userId'] }
    });
    container = c;
    console.log('Connected to Azure Cosmos DB');
  } catch (err) {
    console.warn('Cosmos DB connection failed, using in-memory:', err.message);
  }
}

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'chat-service',
    storage: container ? 'cosmos-db' : 'in-memory'
  });
});

// Get chat history for a user
app.get('/chat/:userId', async (req, res) => {
  const { userId } = req.params;
  try {
    if (container) {
      const { resources } = await container.items.query({
        query: 'SELECT * FROM c WHERE c.userId = @userId ORDER BY c._ts DESC OFFSET 0 LIMIT 50',
        parameters: [{ name: '@userId', value: userId }]
      }).fetchAll();
      return res.json(resources);
    }
    // In-memory fallback
    const history = inMemoryStore.get(userId) || [];
    res.json(history.slice(-50).reverse());
  } catch (err) {
    console.error('Get history error:', err.message);
    res.status(500).json({ error: 'Failed to retrieve chat history' });
  }
});

// Save a chat turn
app.post('/chat', async (req, res) => {
  const { userId, office, question, answer, sourceDocs, sources } = req.body;
  if (!userId || !question || !answer) {
    return res.status(400).json({ error: 'userId, question and answer are required' });
  }

  const record = {
    id: `${userId}-${Date.now()}`,
    userId,
    office: office || 'Global',
    question,
    answer,
    sourceDocs: sourceDocs || 0,
    sources: sources || [],
    timestamp: new Date().toISOString(),
    // Full audit trail for ISO compliance
    auditLog: {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || 'unknown',
      sessionId: req.headers['x-session-id'] || 'no-session'
    }
  };

  try {
    if (container) {
      await container.items.create(record);
    } else {
      // In-memory fallback
      const history = inMemoryStore.get(userId) || [];
      history.push(record);
      // Keep last 100 per user
      if (history.length > 100) history.shift();
      inMemoryStore.set(userId, history);
    }
    res.status(201).json({ id: record.id, stored: container ? 'cosmos' : 'memory' });
  } catch (err) {
    console.error('Save chat error:', err.message);
    res.status(500).json({ error: 'Failed to save chat history' });
  }
});

// Clear history for a user (GDPR)
app.delete('/chat/:userId', async (req, res) => {
  const { userId } = req.params;
  try {
    if (container) {
      const { resources } = await container.items.query({
        query: 'SELECT c.id FROM c WHERE c.userId = @userId',
        parameters: [{ name: '@userId', value: userId }]
      }).fetchAll();
      for (const item of resources) {
        await container.item(item.id, userId).delete();
      }
    } else {
      inMemoryStore.delete(userId);
    }
    res.json({ message: `Chat history cleared for user ${userId}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to clear history' });
  }
});

const PORT = process.env.PORT || 3002;
app.listen(PORT, async () => {
  await initCosmos();
  console.log(`Chat Service running on http://localhost:${PORT}`);
});
