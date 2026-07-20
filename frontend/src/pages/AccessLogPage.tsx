import { useEffect, useState } from 'react';
import { Clock, ShieldAlert, RefreshCw, Power, Users, Activity } from 'lucide-react';

interface AccessEntry {
  timestamp: string;
  hour: string;
  ip: string;
  method: string;
  path: string;
  status_code: number;
  user_agent: string;
}

interface HourlySummary {
  hour: string;
  count: number;
  unique_ips: number;
  ips: string[];
}

export default function AccessLogPage() {
  const [logs, setLogs] = useState<AccessEntry[]>([]);
  const [summary, setSummary] = useState<HourlySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/system/logs?limit=100');
      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const data = await res.json();
      setLogs(data.logs || []);
      setSummary(data.hourly_summary || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch access logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(fetchLogs, 10000); // Auto refresh every 10s
    return () => clearInterval(interval);
  }, []);

  const handleShutdown = async () => {
    if (!window.confirm('Are you sure you want to stop (kill) the backend server?')) return;
    try {
      await fetch('/api/system/shutdown', { method: 'POST' });
      alert('Server shutdown initiated. Processes will terminate shorty.');
    } catch (err) {
      alert(`Error shutting down server: ${err}`);
    }
  };

  return (
    <div style={{ flex: 1, padding: '24px', overflowY: 'auto', background: 'var(--bg-surface)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={20} style={{ color: 'var(--accent)' }} /> Server Access Logs
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
            Monitor client access by IP and hour for user tracking & server control.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn--secondary btn--sm" onClick={fetchLogs} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <RefreshCw size={13} className={loading ? 'spin' : ''} /> Refresh
          </button>
          <button className="btn btn--danger btn--sm" onClick={handleShutdown} style={{ display: 'flex', alignItems: 'center', gap: 6, backgroundColor: '#ef4444', color: '#fff' }}>
            <Power size={13} /> Kill Server
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: 12, backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid #ef4444', borderRadius: 8, color: '#ef4444', marginBottom: 20 }}>
          <ShieldAlert size={16} style={{ display: 'inline', marginRight: 6 }} /> {error}
        </div>
      )}

      {/* Hourly Summary Cards / Table */}
      <div style={{ marginBottom: 28 }}>
        <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Users size={16} /> Hourly Access Statistics
        </h3>

        {summary.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>No hourly access records found yet.</div>
        ) : (
          <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                  <th style={{ padding: '10px 14px' }}>Time Range (Hour)</th>
                  <th style={{ padding: '10px 14px' }}>Total Requests</th>
                  <th style={{ padding: '10px 14px' }}>Unique Client IPs</th>
                  <th style={{ padding: '10px 14px' }}>Client IP List</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((row, i) => (
                  <tr key={row.hour} style={{ borderBottom: i < summary.length - 1 ? '1px solid var(--border)' : 'none' }}>
                    <td style={{ padding: '10px 14px', fontWeight: 600 }}>{row.hour}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <span style={{ backgroundColor: 'rgba(59, 130, 246, 0.15)', color: 'var(--accent)', padding: '2px 8px', borderRadius: 12, fontWeight: 600 }}>
                        {row.count} reqs
                      </span>
                    </td>
                    <td style={{ padding: '10px 14px' }}>{row.unique_ips} IP(s)</td>
                    <td style={{ padding: '10px 14px', color: 'var(--text-secondary)' }}>
                      {row.ips.join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Raw Logs */}
      <div>
        <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Activity size={16} /> Real-time Access Activity (Last 100)
        </h3>

        {logs.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>No recent activity logged.</div>
        ) : (
          <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                  <th style={{ padding: '8px 12px' }}>Timestamp</th>
                  <th style={{ padding: '8px 12px' }}>Client IP</th>
                  <th style={{ padding: '8px 12px' }}>Method</th>
                  <th style={{ padding: '8px 12px' }}>Path</th>
                  <th style={{ padding: '8px 12px' }}>Status</th>
                  <th style={{ padding: '8px 12px' }}>User-Agent</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((entry, idx) => (
                  <tr key={idx} style={{ borderBottom: idx < logs.length - 1 ? '1px solid var(--border)' : 'none', fontFamily: 'monospace' }}>
                    <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>{entry.timestamp}</td>
                    <td style={{ padding: '8px 12px', fontWeight: 600, color: 'var(--accent)' }}>{entry.ip}</td>
                    <td style={{ padding: '8px 12px' }}>{entry.method}</td>
                    <td style={{ padding: '8px 12px', wordBreak: 'break-all' }}>{entry.path}</td>
                    <td style={{ padding: '8px 12px' }}>
                      <span style={{ color: entry.status_code >= 400 ? '#ef4444' : '#10b981', fontWeight: 600 }}>
                        {entry.status_code}
                      </span>
                    </td>
                    <td style={{ padding: '8px 12px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 200, whiteSpace: 'nowrap' }}>
                      {entry.user_agent}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
