import { useEffect, useState } from 'react';
import { supabase, AuditLog } from '@/lib/supabase';
import { Search, Download, Clock, User } from 'lucide-react';

export default function AuditLogs() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  useEffect(() => { loadLogs(); }, []);

  async function loadLogs() {
    try {
      const [logsRes, usersRes] = await Promise.all([
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(500),
        supabase.from('profiles').select('id, name'),
      ]);
      const enriched = (logsRes.data || []).map(log => ({
        ...log,
        user_name: usersRes.data?.find(u => u.id === log.user_id)?.name || 'System',
      }));
      setLogs(enriched);
    } finally { setLoading(false); }
  }

  const filtered = logs.filter(log => {
    const matchesSearch = log.action.toLowerCase().includes(search.toLowerCase()) || log.user_name?.toLowerCase().includes(search.toLowerCase());
    const matchesAction = actionFilter === 'all' || log.action.startsWith(actionFilter);
    return matchesSearch && matchesAction;
  });

  const actionCategories = [...new Set(logs.map(l => l.action.split('.')[0]))];

  function exportLogs() {
    const csv = [
      ['Timestamp', 'User', 'Action', 'Entity Type', 'Entity ID', 'IP Address'].join(','),
      ...filtered.map(l => [
        new Date(l.created_at).toISOString(),
        l.user_name,
        l.action,
        l.entity_type || '',
        l.entity_id || '',
        l.ip_address || '',
      ].join(','))
    ].join('\n');
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  }

  const actionColors: Record<string, string> = {
    task: 'bg-blue-50 text-blue-700',
    user: 'bg-purple-50 text-purple-700',
    customer: 'bg-green-50 text-green-700',
    settings: 'bg-amber-50 text-amber-700',
    content: 'bg-pink-50 text-pink-700',
  };

  if (loading) return <div className="animate-pulse"><div className="h-8 bg-neutral-200 rounded w-32"></div></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-neutral-900">Audit Logs</h1>
        <button onClick={exportLogs} className="flex items-center gap-2 px-4 py-2.5 bg-neutral-100 text-neutral-700 rounded-xl hover:bg-neutral-200">
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <input type="text" placeholder="Search logs..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-neutral-200" />
        </div>
        <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="px-4 py-2.5 rounded-xl border border-neutral-200">
          <option value="all">All Actions</option>
          {actionCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-100">
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Timestamp</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">User</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Action</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Entity</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={5} className="px-6 py-12 text-center text-neutral-500">No logs found</td></tr>
              ) : (
                filtered.map(log => {
                  const actionType = log.action.split('.')[0];
                  return (
                    <tr key={log.id} className="hover:bg-neutral-50">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 text-sm text-neutral-500">
                          <Clock className="w-4 h-4" />
                          {new Date(log.created_at).toLocaleString()}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-neutral-100 flex items-center justify-center">
                            <User className="w-4 h-4 text-neutral-500" />
                          </div>
                          <span className="text-sm font-medium text-neutral-900">{log.user_name}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${actionColors[actionType] || 'bg-neutral-100 text-neutral-600'}`}>
                          {log.action}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-neutral-500">
                        {log.entity_type && <span>{log.entity_type}</span>}
                        {log.entity_id && <span className="text-xs text-neutral-400 ml-1">({log.entity_id.slice(0, 8)}...)</span>}
                      </td>
                      <td className="px-6 py-4 text-sm text-neutral-500">
                        {log.ip_address && <span className="text-xs bg-neutral-100 px-2 py-1 rounded">{log.ip_address}</span>}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-sm text-neutral-500 text-center">Showing {filtered.length} of {logs.length} logs</p>
    </div>
  );
}
