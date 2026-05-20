import { useState, useRef, useEffect } from 'react';

const API = process.env.REACT_APP_API_URL || 'http://localhost:3000';

const SAMPLE_QUESTIONS = [
  'What are Brunswick\'s core advisory services?',
  'How does Brunswick support clients during regulatory crises?',
  'What industries does Brunswick specialise in?',
  'How does Brunswick handle media relations for clients?'
];

export default function ChatWindow({ office, userId }) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: `Hello! I'm the Brunswick AI (Claude) Assistant. I can answer questions about Brunswick's services, client strategies, and internal knowledge base.\n\nYou're currently connected to the **${office}** office context. Ask me anything!`,
      timestamp: new Date().toISOString()
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [tokenCount, setTokenCount] = useState(0);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Update greeting when office changes
  useEffect(() => {
    setMessages([{
      role: 'assistant',
      content: `Hello! I'm the Brunswick AI (Claude) Assistant connected to the **${office}** office. Ask me anything about Brunswick's knowledge base.`,
      timestamp: new Date().toISOString()
    }]);
  }, [office]);

  const sendMessage = async (questionOverride) => {
    const question = questionOverride || input;
    if (!question.trim() || loading) return;
    setInput('');

    const userMsg = { role: 'user', content: question, timestamp: new Date().toISOString() };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await fetch(`${API}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, officeContext: office, userId })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      setMessages(prev => [...prev, {
        role: 'assistant',
        content: data.answer,
        sourceDocs: data.sourceDocs,
        sources: data.sources || [],
        tokensUsed: data.tokensUsed,
        timestamp: data.timestamp
      }]);

      if (data.tokensUsed) setTokenCount(prev => prev + data.tokensUsed);

      // Save to chat history
      fetch(`${API}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId, office,
          question, answer: data.answer,
          sourceDocs: data.sourceDocs,
          sources: data.sources
        })
      }).catch(() => {});

    } catch (err) {
      setMessages(prev => [...prev, {
        role: 'error',
        content: err.message.includes('Failed to fetch')
          ? 'Cannot connect to AI Gateway. Make sure services are running (docker-compose up)'
          : `Error: ${err.message}`,
        timestamp: new Date().toISOString()
      }]);
    } finally {
      setLoading(false);
    }
  };

  const msgStyle = (role) => ({
    marginBottom: 16,
    padding: '12px 16px',
    borderRadius: 10,
    maxWidth: '85%',
    alignSelf: role === 'user' ? 'flex-end' : 'flex-start',
    background: role === 'user' ? '#003366' : role === 'error' ? '#fff2f2' : '#fff',
    color: role === 'user' ? '#fff' : role === 'error' ? '#cc0000' : '#1a1a1a',
    boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
    border: role === 'error' ? '1px solid #ffcccc' : 'none',
    lineHeight: 1.6,
    fontSize: 14,
    whiteSpace: 'pre-wrap'
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 180px)', background: '#fff', borderRadius: 12, boxShadow: '0 2px 12px rgba(0,0,0,0.08)', overflow: 'hidden' }}>

      {/* Sample questions */}
      <div style={{ padding: '12px 16px', borderBottom: '1px solid #eee', background: '#fafafa' }}>
        <div style={{ fontSize: 12, color: '#888', marginBottom: 8 }}>Quick questions:</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {SAMPLE_QUESTIONS.map((q, i) => (
            <button key={i} onClick={() => sendMessage(q)} style={{
              padding: '4px 10px', borderRadius: 20, border: '1px solid #d0d8e8',
              background: '#fff', cursor: 'pointer', fontSize: 12, color: '#003366',
              whiteSpace: 'nowrap'
            }}>{q}</button>
          ))}
        </div>
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column' }}>
        {messages.map((msg, i) => (
          <div key={i} style={msgStyle(msg.role)}>
            {msg.role !== 'user' && (
              <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 6, opacity: 0.6, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                {msg.role === 'assistant' ? 'Brunswick AI (Claude)' : 'Error'}
              </div>
            )}
            <div>{msg.content}</div>
            {msg.sourceDocs > 0 && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #eee', fontSize: 11, color: '#888' }}>
                Based on {msg.sourceDocs} document{msg.sourceDocs > 1 ? 's' : ''} from knowledge base
                {msg.sources?.length > 0 && (
                  <span> · {msg.sources.map(s => s.title).join(', ')}</span>
                )}
                {msg.tokensUsed && <span> · {msg.tokensUsed} tokens</span>}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div style={{ ...msgStyle('assistant'), opacity: 0.7 }}>
            <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 6, opacity: 0.6, textTransform: 'uppercase' }}>Brunswick AI (Claude)</div>
            <span>Searching knowledge base</span>
            <span style={{ animation: 'blink 1s infinite' }}>...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div style={{ padding: '12px 16px', borderTop: '1px solid #eee', background: '#fafafa' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
            placeholder="Ask about client strategies, market briefings, or internal policies... (Enter to send)"
            rows={2}
            style={{
              flex: 1, padding: '10px 14px', borderRadius: 8,
              border: '1px solid #d0d8e8', fontSize: 14, resize: 'none',
              fontFamily: 'inherit', outline: 'none'
            }}
          />
          <button
            onClick={() => sendMessage()}
            disabled={loading || !input.trim()}
            style={{
              padding: '10px 20px', borderRadius: 8, height: 44,
              background: loading || !input.trim() ? '#ccc' : '#003366',
              color: '#fff', border: 'none', cursor: loading ? 'not-allowed' : 'pointer',
              fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap'
            }}
          >
            {loading ? 'Thinking...' : 'Send'}
          </button>
        </div>
        {tokenCount > 0 && (
          <div style={{ fontSize: 11, color: '#aaa', marginTop: 6 }}>
            Session total: {tokenCount.toLocaleString()} tokens used
          </div>
        )}
      </div>
    </div>
  );
}
