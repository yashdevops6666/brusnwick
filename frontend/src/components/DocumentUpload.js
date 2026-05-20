import { useState, useRef } from 'react';

const API = process.env.REACT_APP_API_URL || 'http://localhost:3000';
const DOC_API = process.env.REACT_APP_DOC_URL || 'http://localhost:3003';

const OFFICES = ['Global', 'London', 'New York', 'Dubai', 'Singapore', 'Tokyo', 'Sydney'];
const DOC_TYPES = ['general', 'client-brief', 'market-report', 'internal-policy', 'case-study'];

export default function DocumentUpload({ office }) {
  const [selectedOffice, setSelectedOffice] = useState(office);
  const [docType, setDocType] = useState('general');
  const [title, setTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const fileRef = useRef();

  const handleUpload = async () => {
    if (!title.trim()) return alert('Please enter a document title');
    if (!textContent.trim() && !file) return alert('Please provide content or upload a file');

    setUploading(true);
    setResult(null);

    try {
      let response, data;

      if (file) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('title', title);
        formData.append('office', selectedOffice);
        formData.append('documentType', docType);

        response = await fetch(`${DOC_API}/upload`, { method: 'POST', body: formData });
      } else {
        response = await fetch(`${DOC_API}/index-text`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, content: textContent, office: selectedOffice, documentType: docType })
        });
      }

      data = await response.json();

      if (response.ok) {
        setResult({ success: true, message: data.message || `Document "${title}" indexed successfully`, chunks: data.chunks || data.totalChunks });
        setTitle('');
        setTextContent('');
        setFile(null);
        if (fileRef.current) fileRef.current.value = '';
      } else {
        setResult({ success: false, message: data.error || 'Upload failed' });
      }
    } catch (err) {
      setResult({ success: false, message: `Connection error: ${err.message}` });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div style={{ background: '#fff', borderRadius: 12, padding: 24, boxShadow: '0 2px 12px rgba(0,0,0,0.08)' }}>
      <h2 style={{ fontSize: 18, fontWeight: 600, color: '#003366', marginBottom: 6 }}>Upload Documents to Knowledge Base</h2>
      <p style={{ color: '#666', fontSize: 14, marginBottom: 24 }}>
        Index documents so the AI can answer questions about them. Supports PDF, TXT, or paste text directly.
      </p>

      <div style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <label style={labelStyle}>Document title *</label>
            <input
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. London Office Q4 Client Brief"
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Office</label>
            <select value={selectedOffice} onChange={e => setSelectedOffice(e.target.value)} style={inputStyle}>
              {OFFICES.map(o => <option key={o}>{o}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label style={labelStyle}>Document type</label>
          <select value={docType} onChange={e => setDocType(e.target.value)} style={inputStyle}>
            {DOC_TYPES.map(t => <option key={t} value={t}>{t.replace('-', ' ')}</option>)}
          </select>
        </div>

        <div>
          <label style={labelStyle}>Upload file (PDF, TXT)</label>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt,.csv"
            onChange={e => setFile(e.target.files[0])}
            style={{ ...inputStyle, padding: '8px' }}
          />
          {file && <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>Selected: {file.name} ({(file.size / 1024).toFixed(1)} KB)</div>}
        </div>

        <div>
          <label style={labelStyle}>Or paste text content</label>
          <textarea
            value={textContent}
            onChange={e => setTextContent(e.target.value)}
            placeholder="Paste document text here..."
            rows={8}
            style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }}
          />
        </div>

        <button
          onClick={handleUpload}
          disabled={uploading || !title.trim() || (!textContent.trim() && !file)}
          style={{
            padding: '12px 24px', borderRadius: 8, border: 'none',
            background: uploading ? '#ccc' : '#003366', color: '#fff',
            fontWeight: 600, fontSize: 14, cursor: uploading ? 'not-allowed' : 'pointer'
          }}
        >
          {uploading ? 'Processing & Indexing...' : 'Upload & Index Document'}
        </button>

        {result && (
          <div style={{
            padding: 16, borderRadius: 8,
            background: result.success ? '#f0f9f4' : '#fff2f2',
            border: `1px solid ${result.success ? '#b7dfc9' : '#ffcccc'}`,
            color: result.success ? '#1a6b3c' : '#cc0000',
            fontSize: 14
          }}>
            {result.success ? '✓ ' : '✗ '}{result.message}
            {result.chunks && <span style={{ opacity: 0.7 }}> ({result.chunks} chunks indexed)</span>}
          </div>
        )}
      </div>
    </div>
  );
}

const labelStyle = { display: 'block', fontSize: 13, fontWeight: 500, color: '#444', marginBottom: 6 };
const inputStyle = { width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #d0d8e8', fontSize: 14, outline: 'none', background: '#fafafa' };
