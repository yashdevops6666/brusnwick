import { useState, useEffect } from 'react';

const SERVICES = [
  { name: 'AI Gateway', url: 'http://localhost:3000/health', description: 'Main routing layer' },
  { name: 'RAG Service', url: 'http://localhost:3001/health', description: 'AI search + GPT-4o' },
  { name: 'Chat Service', url: 'http://localhost:3002/health', description: 'History + audit logs' },
  { name: 'Doc Intelligence', url: 'http://localhost:3003/health', description: 'Document processing' }
];

export default function HealthStatus() {
  const [statuses, setStatuses] = useState({});
  const [checking, setChecking] = useState(false);

  const checkAll = async () => {
    setChecking(true);
    const results = {};
    await Promise.all(SERVICES.map(async (svc) => {
      const start = Date.now();
      try {
        const res = await fetch(svc.url, { signal: AbortSignal.timeout(3000) });
        const data = await res.json();
        results[svc.name] = { ok: true, latency: Date.now() - start, data };
      } catch (err) {
        results[svc.name] = { ok: false, latency: Date.now() - start, error: err.message };
      }
    }));
    setStatuses(results);
    setChecking(false);
  };

  useEffect(() => { checkAll(); }, []);

  const allOk = Object.values(statuses).length > 0 && Object.values(statuses).every(s => s.ok);

  return (
    <div style={{ background: '#fff', borderRadius: 12, padding: 24, boxShadow: '0 2px 12px rgba(0,0,0,0.08)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 600, color: '#003366' }}>System Status</h2>
          <p style={{ color: '#666', fontSize: 13, marginTop: 4 }}>Real-time health of all Brunswick AI platform services</p>
        </div>
        <button onClick={checkAll} disabled={checking} style={{
          padding: '8px 16px', borderRadius: 8, border: '1px solid #003366',
          background: '#fff', color: '#003366', cursor: 'pointer', fontWeight: 500, fontSize: 13
        }}>
          {checking ? 'Checking...' : 'Refresh'}
        </button>
      </div>

      {Object.keys(statuses).length > 0 && (
        <div style={{
          padding: '10px 16px', borderRadius: 8, marginBottom: 20,
          background: allOk ? '#f0f9f4' : '#fff8f0',
          border: `1px solid ${allOk ? '#b7dfc9' : '#ffd0a0'}`,
          color: allOk ? '#1a6b3c' : '#cc6600',
          fontSize: 14, fontWeight: 500
        }}>
          {allOk ? '✓ All services operational' : '⚠ Some services need attention — check your .env file and run docker-compose up'}
        </div>
      )}

      <div style={{ display: 'grid', gap: 12 }}>
        {SERVICES.map(svc => {
          const status = statuses[svc.name];
          return (
            <div key={svc.name} style={{
              padding: 16, borderRadius: 10, border: '1px solid #e8edf2',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 12, height: 12, borderRadius: '50%',
                  background: !status ? '#ccc' : status.ok ? '#22c55e' : '#ef4444'
                }} />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14, color: '#1a1a1a' }}>{svc.name}</div>
                  <div style={{ fontSize: 12, color: '#888' }}>{svc.description}</div>
                  {status?.data?.storage && (
                    <div style={{ fontSize: 11, color: '#666', marginTop: 2 }}>
                      Storage: {status.data.storage}
                    </div>
                  )}
                  {status?.data?.searchConnected !== undefined && (
                    <div style={{ fontSize: 11, color: '#666', marginTop: 2 }}>
                      Azure AI Search: {status.data.searchConnected ? 'connected' : 'not configured (using fallback)'}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                {status ? (
                  <>
                    <div style={{ fontSize: 13, fontWeight: 500, color: status.ok ? '#22c55e' : '#ef4444' }}>
                      {status.ok ? 'Online' : 'Offline'}
                    </div>
                    <div style={{ fontSize: 11, color: '#aaa' }}>{status.latency}ms</div>
                  </>
                ) : (
                  <div style={{ fontSize: 13, color: '#ccc' }}>Checking...</div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ marginTop: 24, padding: 16, background: '#f5f7fa', borderRadius: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#444', marginBottom: 12 }}>Quick setup guide</div>
        <div style={{ fontFamily: 'monospace', fontSize: 12, color: '#555', lineHeight: 1.8 }}>
          <div>1. Copy .env.example to .env and fill in Azure credentials</div>
          <div>2. Run: <strong>docker-compose up --build</strong></div>
          <div>3. Open: <strong>http://localhost</strong></div>
          <div>4. Upload a document, then ask questions about it</div>
        </div>
      </div>
    </div>
  );
}
