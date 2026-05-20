import { useState } from 'react';
import ChatWindow from './components/ChatWindow';
import DocumentUpload from './components/DocumentUpload';
import HealthStatus from './components/HealthStatus';

const OFFICES = [
  'Global', 'London', 'New York', 'Dubai', 'Singapore',
  'Tokyo', 'Sydney', 'Hong Kong', 'Paris', 'Frankfurt'
];

const USERS = ['alice.johnson', 'bob.smith', 'carol.white', 'david.lee'];

export default function App() {
  const [activeTab, setActiveTab] = useState('chat');
  const [office, setOffice] = useState('London');
  const [userId, setUserId] = useState('alice.johnson');

  const tabStyle = (tab) => ({
    padding: '10px 20px',
    border: 'none',
    background: activeTab === tab ? '#003366' : 'transparent',
    color: activeTab === tab ? '#fff' : '#003366',
    cursor: 'pointer',
    fontWeight: 500,
    borderRadius: '6px 6px 0 0',
    fontSize: 14
  });

  return (
    <div style={{ minHeight: '100vh', background: '#f0f2f5' }}>
      {/* Header */}
      <div style={{
        background: '#003366', color: '#fff', padding: '0 24px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        height: 60, boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 36, height: 36, background: '#fff', borderRadius: 6,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 700, color: '#003366', fontSize: 14
          }}>B</div>
          <div>
            <div style={{ fontWeight: 600, fontSize: 16 }}>Brunswick AI Platform</div>
            <div style={{ fontSize: 11, opacity: 0.75 }}>Internal Knowledge Assistant</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <select
            value={office}
            onChange={e => setOffice(e.target.value)}
            style={{ padding: '6px 10px', borderRadius: 6, border: 'none', fontSize: 13, cursor: 'pointer' }}
          >
            {OFFICES.map(o => <option key={o}>{o}</option>)}
          </select>
          <select
            value={userId}
            onChange={e => setUserId(e.target.value)}
            style={{ padding: '6px 10px', borderRadius: 6, border: 'none', fontSize: 13, cursor: 'pointer' }}
          >
            {USERS.map(u => <option key={u}>{u}</option>)}
          </select>
          <div style={{
            width: 32, height: 32, background: '#0066cc', borderRadius: '50%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 600, fontSize: 13
          }}>
            {userId.charAt(0).toUpperCase()}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ background: '#e8edf2', padding: '0 24px', display: 'flex', gap: 4, paddingTop: 12 }}>
        {[
          { key: 'chat', label: 'AI Assistant' },
          { key: 'upload', label: 'Upload Documents' },
          { key: 'status', label: 'System Status' }
        ].map(tab => (
          <button key={tab.key} style={tabStyle(tab.key)} onClick={() => setActiveTab(tab.key)}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ padding: 24, maxWidth: 1000, margin: '0 auto' }}>
        {activeTab === 'chat' && <ChatWindow office={office} userId={userId} />}
        {activeTab === 'upload' && <DocumentUpload office={office} />}
        {activeTab === 'status' && <HealthStatus />}
      </div>
    </div>
  );
}
