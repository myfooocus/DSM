import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Download, FileJson, FileSpreadsheet, Calendar, Database, Users, UserCircle, CheckSquare, ClipboardList } from 'lucide-react';

type ExportType = 'users' | 'customers' | 'tasks' | 'audit_logs';
type ExportFormat = 'csv' | 'json';

interface ExportConfig {
  type: ExportType;
  label: string;
  icon: typeof Users;
  description: string;
}

const EXPORT_CONFIGS: ExportConfig[] = [
  { type: 'users', label: 'Users', icon: Users, description: 'Export all user profiles and subscription data' },
  { type: 'customers', label: 'Customers', icon: UserCircle, description: 'Export customer records with contact info and status' },
  { type: 'tasks', label: 'Tasks', icon: CheckSquare, description: 'Export tasks with assignments, priorities, and statuses' },
  { type: 'audit_logs', label: 'Audit Logs', icon: ClipboardList, description: 'Export system audit logs for compliance' },
];

export default function AdminExport() {
  const { profile } = useAuth();
  const [exporting, setExporting] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  async function fetchData(type: ExportType) {
    let query;
    
    switch (type) {
      case 'users':
        query = supabase.from('profiles').select('id, email, name, phone, role, status, subscription_plan, subscription_status, subscription_started_at, created_at, updated_at');
        break;
      case 'customers':
        query = supabase.from('customers').select('id, first_name, last_name, email, phone, address, status, tags, source, created_at, updated_at');
        break;
      case 'tasks':
        query = supabase.from('tasks').select('id, title, description, priority, status, due_date, created_at, updated_at');
        break;
      case 'audit_logs':
        query = supabase.from('audit_logs').select('id, user_id, action, entity_type, entity_id, details, created_at');
        break;
      default:
        return [];
    }
    
    // Apply date filters if set
    if (dateFrom) {
      query = query.gte('created_at', dateFrom);
    }
    if (dateTo) {
      query = query.lte('created_at', dateTo + 'T23:59:59');
    }
    
    const { data } = await query.order('created_at', { ascending: false });
    return data || [];
  }

  function convertToCSV(data: Record<string, unknown>[]): string {
    if (data.length === 0) return '';
    
    const headers = Object.keys(data[0]);
    const csvRows = [headers.join(',')];
    
    for (const row of data) {
      const values = headers.map(header => {
        const val = row[header];
        if (val === null || val === undefined) return '';
        if (typeof val === 'object') return `"${JSON.stringify(val).replace(/"/g, '""')}"`;
        const stringVal = String(val);
        if (stringVal.includes(',') || stringVal.includes('"') || stringVal.includes('\n')) {
          return `"${stringVal.replace(/"/g, '""')}"`;
        }
        return stringVal;
      });
      csvRows.push(values.join(','));
    }
    
    return csvRows.join('\n');
  }

  function downloadFile(content: string, filename: string, mimeType: string) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleExport(type: ExportType, format: ExportFormat) {
    setExporting(`${type}-${format}`);
    
    try {
      const data = await fetchData(type);
      const timestamp = new Date().toISOString().split('T')[0];
      
      if (format === 'json') {
        const content = JSON.stringify(data, null, 2);
        downloadFile(content, `${type}_export_${timestamp}.json`, 'application/json');
      } else {
        const content = convertToCSV(data);
        downloadFile(content, `${type}_export_${timestamp}.csv`, 'text/csv');
      }
      
      // Log the export action
      await supabase.from('audit_logs').insert({
        user_id: profile?.id,
        action: `data.export.${type}`,
        entity_type: 'export',
        details: { format, record_count: data.length, date_from: dateFrom || null, date_to: dateTo || null },
      });
    } finally {
      setExporting(null);
    }
  }

  async function handleExportAll() {
    setExporting('all');
    
    try {
      const timestamp = new Date().toISOString().split('T')[0];
      const allData: Record<string, unknown[]> = {};
      
      for (const config of EXPORT_CONFIGS) {
        allData[config.type] = await fetchData(config.type);
      }
      
      const content = JSON.stringify(allData, null, 2);
      downloadFile(content, `full_backup_${timestamp}.json`, 'application/json');
      
      await supabase.from('audit_logs').insert({
        user_id: profile?.id,
        action: 'data.export.full_backup',
        entity_type: 'export',
        details: { 
          users_count: allData.users.length,
          customers_count: allData.customers.length,
          tasks_count: allData.tasks.length,
          audit_logs_count: allData.audit_logs.length,
        },
      });
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Export Data</h1>
          <p className="text-neutral-500 mt-1">Download your data in CSV or JSON format</p>
        </div>
        <button 
          onClick={handleExportAll} 
          disabled={exporting === 'all'}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600 disabled:opacity-50"
        >
          <Database className="w-4 h-4" />
          {exporting === 'all' ? 'Exporting...' : 'Export All Data'}
        </button>
      </div>

      {/* Date Range Filter */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
        <div className="flex items-center gap-2 mb-4">
          <Calendar className="w-5 h-5 text-neutral-400" />
          <h2 className="font-semibold text-neutral-900">Date Range Filter</h2>
        </div>
        <p className="text-sm text-neutral-500 mb-4">Optionally filter exported data by creation date</p>
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <label className="block text-sm font-medium text-neutral-700 mb-1">From</label>
            <input 
              type="date" 
              value={dateFrom} 
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20"
            />
          </div>
          <div className="flex-1">
            <label className="block text-sm font-medium text-neutral-700 mb-1">To</label>
            <input 
              type="date" 
              value={dateTo} 
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20"
            />
          </div>
          {(dateFrom || dateTo) && (
            <div className="flex items-end">
              <button 
                onClick={() => { setDateFrom(''); setDateTo(''); }}
                className="px-4 py-2.5 text-neutral-600 hover:bg-neutral-100 rounded-xl"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Export Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {EXPORT_CONFIGS.map(config => {
          const Icon = config.icon;
          return (
            <div key={config.type} className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-primary-50 flex items-center justify-center shrink-0">
                  <Icon className="w-6 h-6 text-primary-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-neutral-900">{config.label}</h3>
                  <p className="text-sm text-neutral-500 mt-1">{config.description}</p>
                  
                  <div className="flex items-center gap-2 mt-4">
                    <button
                      onClick={() => handleExport(config.type, 'csv')}
                      disabled={exporting === `${config.type}-csv`}
                      className="flex items-center gap-2 px-4 py-2 bg-neutral-100 text-neutral-700 rounded-xl hover:bg-neutral-200 disabled:opacity-50 text-sm"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      {exporting === `${config.type}-csv` ? 'Exporting...' : 'CSV'}
                    </button>
                    <button
                      onClick={() => handleExport(config.type, 'json')}
                      disabled={exporting === `${config.type}-json`}
                      className="flex items-center gap-2 px-4 py-2 bg-neutral-100 text-neutral-700 rounded-xl hover:bg-neutral-200 disabled:opacity-50 text-sm"
                    >
                      <FileJson className="w-4 h-4" />
                      {exporting === `${config.type}-json` ? 'Exporting...' : 'JSON'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Info Note */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
        <div className="flex items-start gap-3">
          <Download className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-amber-800">Export Notes</p>
            <ul className="text-sm text-amber-700 mt-1 space-y-1">
              <li>- All exports are logged in the audit trail for compliance</li>
              <li>- CSV format is compatible with Excel and Google Sheets</li>
              <li>- JSON format preserves all data types and nested structures</li>
              <li>- "Export All Data" creates a complete backup in JSON format</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
