require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const multer = require('multer');
const pdfParse = require('pdf-parse');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(morgan('combined'));

// File upload config
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    const allowed = ['application/pdf', 'text/plain', 'text/csv',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only PDF, TXT, CSV, DOCX files are allowed'));
  }
});

const RAG_URL = process.env.RAG_URL || 'http://rag-service:3001';

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'doc-intelligence' });
});

// Extract text from various file types
async function extractText(file) {
  if (file.mimetype === 'application/pdf') {
    const data = await pdfParse(file.buffer);
    return data.text;
  }
  if (file.mimetype === 'text/plain' || file.mimetype === 'text/csv') {
    return file.buffer.toString('utf-8');
  }
  // For DOCX, return basic text (full DOCX parsing would use mammoth)
  return file.buffer.toString('utf-8').replace(/[^\x20-\x7E\n]/g, ' ');
}

// Chunk text into sections for better RAG retrieval
function chunkText(text, chunkSize = 1000, overlap = 200) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    const chunk = text.slice(start, end).trim();
    if (chunk.length > 100) chunks.push(chunk);
    start += chunkSize - overlap;
  }
  return chunks;
}

// Upload and index a document
app.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file && !req.body.content) {
    return res.status(400).json({ error: 'No file or content provided' });
  }

  const office = req.body.office || 'Global';
  const documentType = req.body.documentType || 'general';
  const title = req.body.title || req.file?.originalname || 'Untitled Document';

  try {
    let textContent = '';

    if (req.file) {
      console.log(`Processing file: ${req.file.originalname} (${req.file.size} bytes)`);
      textContent = await extractText(req.file);
    } else {
      textContent = req.body.content;
    }

    if (!textContent || textContent.trim().length < 10) {
      return res.status(400).json({ error: 'Could not extract text from document' });
    }

    // Split into chunks for better retrieval
    const chunks = chunkText(textContent);
    console.log(`Document "${title}" split into ${chunks.length} chunks`);

    // Index each chunk into RAG service
    const { default: fetch } = await import('node-fetch');
    const indexResults = [];

    for (let i = 0; i < chunks.length; i++) {
      const docId = `${Date.now()}-chunk-${i}`;
      try {
        const response = await fetch(`${RAG_URL}/index`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: docId,
            title: chunks.length > 1 ? `${title} (Part ${i + 1}/${chunks.length})` : title,
            content: chunks[i],
            office,
            documentType
          })
        });
        const result = await response.json();
        indexResults.push({ chunkId: docId, success: response.ok, message: result.message });
      } catch (err) {
        indexResults.push({ chunkId: docId, success: false, error: err.message });
      }
    }

    const successCount = indexResults.filter(r => r.success).length;
    res.json({
      success: true,
      title,
      office,
      documentType,
      totalChunks: chunks.length,
      indexedChunks: successCount,
      textLength: textContent.length,
      message: `Document "${title}" processed: ${successCount}/${chunks.length} chunks indexed`
    });

  } catch (err) {
    console.error('Upload error:', err.message);
    res.status(500).json({ error: 'Document processing failed', details: err.message });
  }
});

// Index raw text content directly
app.post('/index-text', async (req, res) => {
  const { title, content, office = 'Global', documentType = 'general' } = req.body;
  if (!title || !content) return res.status(400).json({ error: 'title and content required' });

  try {
    const chunks = chunkText(content);
    const { default: fetch } = await import('node-fetch');

    for (let i = 0; i < chunks.length; i++) {
      await fetch(`${RAG_URL}/index`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: `${Date.now()}-${i}`,
          title: chunks.length > 1 ? `${title} (${i + 1}/${chunks.length})` : title,
          content: chunks[i],
          office,
          documentType
        })
      });
    }

    res.json({ success: true, chunks: chunks.length, title });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3003;
app.listen(PORT, () => console.log(`Doc Intelligence running on http://localhost:${PORT}`));
