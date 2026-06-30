'use client';

import React, { useEffect, useRef, useState } from 'react';


export default function Home() {
  const containerRef = useRef<HTMLDivElement>(null);
  const rfbRef = useRef<any>(null);

  const [apiUrl, setApiUrl] = useState('https://console.getwebup.in');
  const [vmId, setVmId] = useState('505');
  const [jwtToken, setJwtToken] = useState('');
  const [endpointType, setEndpointType] = useState('user');
  
  const [status, setStatus] = useState('Disconnected');
  const [logs, setLogs] = useState<string[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  const addLog = (msg: string) => {
    setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const disconnectVnc = () => {
    if (rfbRef.current) {
      rfbRef.current.disconnect();
      rfbRef.current = null;
    }
    setStatus('Disconnected');
    setIsConnected(false);
    setIsConnecting(false);
    addLog('Disconnected by user');
  };

  const connectVnc = async () => {
    if (!apiUrl || !vmId || !jwtToken) {
      addLog('❌ Please fill in all fields!');
      return;
    }

    setIsConnecting(true);
    setStatus('Requesting API...');

    const cleanApiUrl = apiUrl.replace(/\/+$/, '');
    const endpoint = endpointType === 'admin'
      ? `${cleanApiUrl}/api/admin/vms/${vmId}/console`
      : `${cleanApiUrl}/api/users/vms/${vmId}/console`;

    addLog(`Calling POST ${endpoint}`);

    try {
      // 1. Fetch the VNC Ticket & URL from your backend
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${jwtToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (!resp.ok) {
        throw new Error(`API returned ${resp.status}: ${await resp.text()}`);
      }

      const data = await resp.json();
      addLog(`✅ API Success. wsUrl=${data.wsUrl}`);
      
      if (!data.wsUrl) throw new Error('No wsUrl in response');
      if (!data.password) addLog('⚠️ Warning: No password received from backend!');

      // 2. Initialize noVNC
      setStatus('Connecting VNC...');
      
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
        
        const { default: RFB } = await import('@novnc/novnc');
        const rfb = new RFB(containerRef.current, data.wsUrl);
        rfbRef.current = rfb;

        rfb.scaleViewport = true;
        rfb.resizeSession = false;
        rfb.qualityLevel = 6;
        rfb.compressionLevel = 2;

        // 3. Handle VNC Password Challenge
        rfb.addEventListener('credentialsrequired', () => {
          addLog('🔑 VNC Server requested password. Sending ticket...');
          if (data.password) {
            rfb.sendCredentials({ password: data.password });
          } else {
            addLog('❌ Auth will fail: No password available');
          }
        });

        rfb.addEventListener('connect', () => {
          setStatus('Connected 🟢');
          setIsConnected(true);
          setIsConnecting(false);
          addLog('✅ VNC Connected Successfully!');
        });

        rfb.addEventListener('disconnect', (e: any) => {
          const clean = e.detail.clean;
          setStatus('Disconnected 🔴');
          setIsConnected(false);
          setIsConnecting(false);
          addLog(`Disconnected (clean=${clean})`);
        });

        rfb.addEventListener('securityfailure', (e: any) => {
          addLog(`🔴 Security Failure: ${e.detail.reason}`);
        });

        rfb.addEventListener('desktopname', (e: any) => {
          addLog(`Desktop Name: ${e.detail.name}`);
        });
      }

    } catch (err: any) {
      addLog(`❌ Error: ${err.message}`);
      setStatus('Error');
      setIsConnecting(false);
    }
  };

  const sendCtrlAltDel = () => {
    if (rfbRef.current) {
      rfbRef.current.sendCtrlAltDel();
      addLog('⌨️ Sent Ctrl+Alt+Del');
    }
  };

  useEffect(() => {
    return () => {
      if (rfbRef.current) {
        rfbRef.current.disconnect();
      }
    };
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', backgroundColor: '#0f0f1a', color: '#e0e0e0', fontFamily: 'sans-serif' }}>
      <div style={{ padding: '20px', backgroundColor: '#1a1a2e', borderBottom: '1px solid #2a2a4a' }}>
        <h2 style={{ color: '#7c83ff', marginTop: 0 }}>🖥️ Next.js VNC Console</h2>
        <div style={{ display: 'flex', gap: '10px', marginBottom: '10px', flexWrap: 'wrap' }}>
          <input 
            type="text" value={apiUrl} onChange={e => setApiUrl(e.target.value)} 
            placeholder="API URL" style={inputStyle} 
          />
          <input 
            type="text" value={vmId} onChange={e => setVmId(e.target.value)} 
            placeholder="VM ID" style={{...inputStyle, width: '100px'}} 
          />
          <select value={endpointType} onChange={e => setEndpointType(e.target.value)} style={inputStyle}>
            <option value="user">User Endpoint</option>
            <option value="admin">Admin Endpoint</option>
          </select>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <input 
            type="text" value={jwtToken} onChange={e => setJwtToken(e.target.value)} 
            placeholder="JWT Token" style={{...inputStyle, flex: 1}} 
          />
          {!isConnected && !isConnecting && (
            <button onClick={connectVnc} style={{...btnStyle, backgroundColor: '#22c55e', color: '#000'}}>▶ Connect</button>
          )}
          {(isConnected || isConnecting) && (
            <button onClick={disconnectVnc} style={{...btnStyle, backgroundColor: '#ef4444', color: '#fff'}}>■ Disconnect</button>
          )}
        </div>
      </div>
      
      {/* VNC Screen Container */}
      <div 
        ref={containerRef} 
        style={{ flex: 1, backgroundColor: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}
      >
        {!isConnected && !isConnecting && (
          <div style={{ color: '#444' }}>Click connect to view VM screen</div>
        )}

        {/* Floating VNC Controls */}
        {isConnected && (
          <div style={{
            position: 'absolute',
            left: '0',
            top: '50%',
            transform: 'translateY(-50%)',
            backgroundColor: 'rgba(40, 40, 60, 0.9)',
            padding: '10px',
            borderTopRightRadius: '8px',
            borderBottomRightRadius: '8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            boxShadow: '2px 0 10px rgba(0,0,0,0.5)',
            zIndex: 10
          }}>
            <button 
              onClick={sendCtrlAltDel} 
              title="Send Ctrl+Alt+Delete"
              style={{
                backgroundColor: '#3b3b5c',
                color: '#fff',
                border: '1px solid #555',
                borderRadius: '4px',
                padding: '10px',
                cursor: 'pointer',
                fontWeight: 'bold',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                fontSize: '11px',
                gap: '4px'
              }}
              onMouseOver={e => e.currentTarget.style.backgroundColor = '#4a4a75'}
              onMouseOut={e => e.currentTarget.style.backgroundColor = '#3b3b5c'}
            >
              <span style={{ fontSize: '16px' }}>⌨️</span>
              C+A+D
            </button>
            <button 
              onClick={() => {
                if (document.fullscreenElement) {
                  document.exitFullscreen();
                } else {
                  containerRef.current?.requestFullscreen();
                }
              }} 
              title="Toggle Fullscreen"
              style={{
                backgroundColor: '#3b3b5c',
                color: '#fff',
                border: '1px solid #555',
                borderRadius: '4px',
                padding: '10px',
                cursor: 'pointer',
                fontWeight: 'bold',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                fontSize: '11px',
                gap: '4px'
              }}
              onMouseOver={e => e.currentTarget.style.backgroundColor = '#4a4a75'}
              onMouseOut={e => e.currentTarget.style.backgroundColor = '#3b3b5c'}
            >
              <span style={{ fontSize: '16px' }}>⛶</span>
              Full
            </button>
          </div>
        )}
      </div>

      <div style={{ height: '100px', overflowY: 'auto', backgroundColor: '#0a0a15', padding: '10px', borderTop: '1px solid #2a2a4a', fontSize: '12px', fontFamily: 'monospace' }}>
        {logs.map((log, i) => (
          <div key={i} style={{ padding: '2px 0' }}>{log}</div>
        ))}
        {logs.length === 0 && <div style={{ color: '#555' }}>Logs will appear here...</div>}
      </div>
      
      <div style={{ padding: '10px 20px', backgroundColor: '#1a1a2e', borderTop: '1px solid #2a2a4a', fontSize: '13px' }}>
        Status: <strong>{status}</strong>
      </div>
    </div>
  );
}

const inputStyle = {
  padding: '8px 12px',
  backgroundColor: '#0f0f1a',
  border: '1px solid #2a2a4a',
  color: '#e0e0e0',
  borderRadius: '6px',
  outline: 'none'
};

const btnStyle = {
  padding: '8px 20px',
  border: 'none',
  borderRadius: '6px',
  fontWeight: 'bold',
  cursor: 'pointer'
};
