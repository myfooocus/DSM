import { useEffect, useState } from 'react';
import { supabase, AuditLog, Profile } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useIconSize } from '@/contexts/IconSizeContext';
import { 
  Save, Check, Video, Trello, ExternalLink, Unlink, RefreshCw, Send, Bell, Plus, Trash2, Tag, GripVertical,
  User, Link2, FolderOpen, ClipboardList, BarChart3, CreditCard, Download, Settings as SettingsIcon,
  Search, Clock, FileJson, FileSpreadsheet, Calendar, Database, Users, UserCircle, CheckSquare,
  ArrowUp, ArrowDown, History, X, Phone, Smartphone
} from 'lucide-react';

type TabId = 'general' | 'integrations' | 'categories' | 'dropdowns' | 'audit' | 'reports' | 'subscriptions' | 'export';

interface DropdownOption {
  id: string;
  field_name: string;
  label: string;
  position: number;
  is_active: boolean;
  created_at: string;
}

const DROPDOWN_FIELDS = [
  { id: 'source', label: 'Source' },
  { id: 'interest_level', label: 'Interest Level' },
  { id: 'preferred_contact', label: 'Preferred Contact' },
  { id: 'industry', label: 'Industry' },
  { id: 'follow_up_frequency', label: 'Follow-up Frequency' },
];

interface Integration {
  id: string;
  provider: string;
  provider_email?: string;
  connected_at: string;
  settings: Record<string, unknown>;
}

interface ContentCategory {
  id: string;
  name: string;
  content_type: string | null;
  is_default: boolean;
  position: number;
}

interface SubscriptionHistory {
  id: string;
  user_id: string;
  action: string;
  from_plan: string | null;
  to_plan: string | null;
  performed_by: string;
  notes: string | null;
  created_at: string;
  performer?: Profile;
  user?: Profile;
}

const PLANS = [
  { id: 'free', name: 'Free', price: '$0/mo', features: ['Basic access', '5 team members', '100MB storage'] },
  { id: 'pro', name: 'Pro', price: '$29/mo', features: ['Full access', '50 team members', '10GB storage', 'Priority support'] },
  { id: 'enterprise', name: 'Enterprise', price: '$99/mo', features: ['Unlimited access', 'Unlimited members', '100GB storage', '24/7 support', 'Custom integrations'] },
];

const planColors: Record<string, string> = {
  free: 'bg-neutral-100 text-neutral-700',
  pro: 'bg-blue-50 text-blue-700',
  enterprise: 'bg-purple-50 text-purple-700',
};

const statusColors: Record<string, string> = {
  active: 'bg-green-50 text-green-700',
  cancelled: 'bg-red-50 text-red-700',
  past_due: 'bg-amber-50 text-amber-700',
  trialing: 'bg-sky-50 text-sky-700',
};

export default function Settings() {
  const { profile, isAdmin } = useAuth();
  const { sizes: iconSizes, setSizes: setIconSizes, saveSizes: saveIconSizes, SIZE_OPTIONS } = useIconSize();
  const [activeTab, setActiveTab] = useState<TabId>('general');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  
  // General settings
  const [hierarchyDepth, setHierarchyDepth] = useState(3);
  const [disclaimer, setDisclaimer] = useState('');
  const [reminderHours, setReminderHours] = useState(24);
  const [overdueDaily, setOverdueDaily] = useState(true);

  // Integrations
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [connectingProvider, setConnectingProvider] = useState<string | null>(null);
  const [trelloBoardId, setTrelloBoardId] = useState('');
  const [trelloApiKey, setTrelloApiKey] = useState('');
  const [trelloApiToken, setTrelloApiToken] = useState('');
  const [trelloAutoSync, setTrelloAutoSync] = useState(false);
  const [telegramBotToken, setTelegramBotToken] = useState('');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [telegramNotifications, setTelegramNotifications] = useState({ tasks: true, announcements: true });

  // Categories
  const [categories, setCategories] = useState<ContentCategory[]>([]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [deleteModal, setDeleteModal] = useState<{ open: boolean; category: ContentCategory | null }>({ open: false, category: null });
  const [draggedCategory, setDraggedCategory] = useState<string | null>(null);

  // Dropdown Options
  const [dropdownOptions, setDropdownOptions] = useState<DropdownOption[]>([]);
  const [activeDropdownField, setActiveDropdownField] = useState('source');
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [draggedOption, setDraggedOption] = useState<string | null>(null);
  const [deleteOptionModal, setDeleteOptionModal] = useState<{ open: boolean; option: DropdownOption | null }>({ open: false, option: null });

  // Audit logs
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  // Reports
  const [taskStats, setTaskStats] = useState<{ status: string; count: number }[]>([]);
  const [customerFunnel, setCustomerFunnel] = useState<{ status: string; count: number }[]>([]);
  const [taskTrend, setTaskTrend] = useState<{ date: string; completed: number }[]>([]);
  const [topPerformers, setTopPerformers] = useState<{ name: string; tasks: number }[]>([]);

  // Subscriptions
  const [users, setUsers] = useState<Profile[]>([]);
  const [subHistory, setSubHistory] = useState<SubscriptionHistory[]>([]);
  const [subSearch, setSubSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('all');
  const [showChangePlanModal, setShowChangePlanModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);
  const [newPlan, setNewPlan] = useState('');
  const [changeNotes, setChangeNotes] = useState('');

  // Export
  const [exporting, setExporting] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => { loadInitialData(); }, [profile?.id]);

  async function loadInitialData() {
    setLoading(true);
    await Promise.all([loadSettings(), loadIntegrations(), loadCategories(), loadDropdownOptions()]);
    setLoading(false);
  }

  async function loadSettings() {
    const { data } = await supabase.from('system_settings').select('*');
    const settingsMap: Record<string, unknown> = {};
    (data || []).forEach((s: { key: string; value: unknown }) => { settingsMap[s.key] = s.value; });
    
    if (settingsMap.hierarchy_depth) setHierarchyDepth((settingsMap.hierarchy_depth as { value: number }).value);
    if (settingsMap.disclaimer) setDisclaimer((settingsMap.disclaimer as { text: string }).text);
    if (settingsMap.notification_rules) {
      const rules = settingsMap.notification_rules as { task_reminder_hours: number; overdue_daily: boolean };
      setReminderHours(rules.task_reminder_hours);
      setOverdueDaily(rules.overdue_daily);
    }
  }

  async function loadIntegrations() {
    if (!profile?.id) return;
    const { data } = await supabase.from('user_integrations').select('*').eq('user_id', profile.id);
    setIntegrations(data || []);
    
    const trello = (data || []).find(i => i.provider === 'trello');
    if (trello?.settings) {
      const settings = trello.settings as { board_id?: string; api_key?: string; api_token?: string; auto_sync?: boolean };
      setTrelloBoardId(settings.board_id || '');
      setTrelloApiKey(settings.api_key || '');
      setTrelloApiToken(settings.api_token || '');
      setTrelloAutoSync(settings.auto_sync || false);
    }

    const telegram = (data || []).find(i => i.provider === 'telegram');
    if (telegram?.settings) {
      const settings = telegram.settings as { bot_token?: string; chat_id?: string; notifications?: { tasks: boolean; announcements: boolean } };
      setTelegramBotToken(settings.bot_token || '');
      setTelegramChatId(settings.chat_id || '');
      if (settings.notifications) setTelegramNotifications(settings.notifications);
    }
  }

  async function loadCategories() {
    const { data } = await supabase.from('content_categories').select('*').order('position').order('name');
    setCategories(data || []);
  }

  async function loadDropdownOptions() {
    const { data } = await supabase.from('dropdown_options').select('*').order('position');
    setDropdownOptions(data || []);
  }

  async function loadAuditLogs() {
    const [logsRes, usersRes] = await Promise.all([
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('profiles').select('id, name'),
    ]);
    const enriched = (logsRes.data || []).map(log => ({
      ...log,
      user_name: usersRes.data?.find(u => u.id === log.user_id)?.name || 'System',
    }));
    setLogs(enriched);
  }

  async function loadReports() {
    const [tasks, customers, usersData] = await Promise.all([
      supabase.from('tasks').select('status, assignee_id, created_at'),
      supabase.from('customers').select('status'),
      supabase.from('profiles').select('id, name'),
    ]);

    const statusCounts: Record<string, number> = {};
    (tasks.data || []).forEach(t => { statusCounts[t.status] = (statusCounts[t.status] || 0) + 1; });
    setTaskStats(Object.entries(statusCounts).map(([status, count]) => ({ status, count })));

    const custCounts: Record<string, number> = {};
    (customers.data || []).forEach(c => { custCounts[c.status] = (custCounts[c.status] || 0) + 1; });
    const funnelOrder = ['lead', 'contacted', 'interested', 'customer', 'inactive'];
    setCustomerFunnel(funnelOrder.map(status => ({ status, count: custCounts[status] || 0 })));

    const now = new Date();
    const trend: { date: string; completed: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const completed = (tasks.data || []).filter(t => t.status === 'completed' && t.created_at?.startsWith(dateStr)).length;
      trend.push({ date: d.toLocaleDateString('en', { weekday: 'short' }), completed });
    }
    setTaskTrend(trend);

    const userTasks: Record<string, number> = {};
    (tasks.data || []).filter(t => t.status === 'completed').forEach(t => { userTasks[t.assignee_id] = (userTasks[t.assignee_id] || 0) + 1; });
    const performers = Object.entries(userTasks).map(([id, count]) => ({
      name: usersData.data?.find(u => u.id === id)?.name || 'Unknown',
      tasks: count,
    })).sort((a, b) => b.tasks - a.tasks).slice(0, 5);
    setTopPerformers(performers);
  }

  async function loadSubscriptions() {
    const [usersRes, historyRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('subscription_history').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    
    const usersData = usersRes.data || [];
    setUsers(usersData);
    
    const historyData = (historyRes.data || []).map(h => ({
      ...h,
      user: usersData.find(u => u.id === h.user_id),
      performer: usersData.find(u => u.id === h.performed_by),
    }));
    setSubHistory(historyData);
  }

  // Load data when tab changes
  useEffect(() => {
    if (activeTab === 'audit' && logs.length === 0) loadAuditLogs();
    if (activeTab === 'reports' && taskStats.length === 0) loadReports();
    if (activeTab === 'subscriptions' && users.length === 0) loadSubscriptions();
  }, [activeTab]);

  async function saveSettings() {
    setSaving(true);
    try {
      await Promise.all([
        supabase.from('system_settings').upsert({ key: 'hierarchy_depth', value: { value: hierarchyDepth }, updated_by: profile?.id }),
        supabase.from('system_settings').upsert({ key: 'disclaimer', value: { text: disclaimer }, updated_by: profile?.id }),
        supabase.from('system_settings').upsert({ key: 'notification_rules', value: { task_reminder_hours: reminderHours, overdue_daily: overdueDaily }, updated_by: profile?.id }),
      ]);
      await saveIconSizes();
      await supabase.from('audit_logs').insert({ user_id: profile?.id, action: 'settings.updated', entity_type: 'settings' });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally { setSaving(false); }
  }

  const getIntegration = (provider: string) => integrations.find(i => i.provider === provider);

  async function connectProvider(provider: string) {
    setConnectingProvider(provider);
    await new Promise(resolve => setTimeout(resolve, 1500));
    if (!profile?.id) return;
    
    const mockData: Record<string, { provider_email: string; provider_user_id: string }> = {
      zoom: { provider_email: `${profile.name?.toLowerCase().replace(/\s/g, '.')}@zoom.example.com`, provider_user_id: `zoom_${Date.now()}` },
      trello: { provider_email: `${profile.name?.toLowerCase().replace(/\s/g, '.')}@trello.example.com`, provider_user_id: `trello_${Date.now()}` },
      telegram: { provider_email: `@${profile.name?.toLowerCase().replace(/\s/g, '_')}`, provider_user_id: `tg_${Date.now()}` },
    };
    
    const defaultSettings: Record<string, object> = {
      trello: { board_id: '', auto_sync: false },
      telegram: { bot_token: '', chat_id: '', notifications: { tasks: true, announcements: true } },
      zoom: {},
    };

    await supabase.from('user_integrations').upsert({
      user_id: profile.id, provider, ...mockData[provider],
      access_token: `mock_token_${Date.now()}`,
      settings: defaultSettings[provider] || {},
    }, { onConflict: 'user_id,provider' });
    
    setConnectingProvider(null);
    loadIntegrations();
  }

  async function disconnectProvider(provider: string) {
    if (!confirm(`Disconnect ${provider}?`)) return;
    if (!profile?.id) return;
    await supabase.from('user_integrations').delete().eq('user_id', profile.id).eq('provider', provider);
    loadIntegrations();
  }

  async function saveTrelloSettings() {
    const trello = getIntegration('trello');
    if (!trello) return;
    await supabase.from('user_integrations').update({
      settings: { board_id: trelloBoardId, api_key: trelloApiKey, api_token: trelloApiToken, auto_sync: trelloAutoSync },
    }).eq('id', trello.id);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function saveTelegramSettings() {
    const telegram = getIntegration('telegram');
    if (!telegram) return;
    await supabase.from('user_integrations').update({
      settings: { bot_token: telegramBotToken, chat_id: telegramChatId, notifications: telegramNotifications },
    }).eq('id', telegram.id);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function addCategory() {
    if (!newCategoryName.trim()) return;
    const maxPosition = categories.length > 0 ? Math.max(...categories.map(c => c.position || 0)) + 1 : 0;
    await supabase.from('content_categories').insert({ name: newCategoryName.trim(), is_default: false, position: maxPosition });
    setNewCategoryName('');
    loadCategories();
  }

  async function confirmDeleteCategory() {
    if (!deleteModal.category) return;
    await supabase.from('content_categories').delete().eq('id', deleteModal.category.id);
    setDeleteModal({ open: false, category: null });
    loadCategories();
  }

  async function handleDragEnd(targetId: string) {
    if (!draggedCategory || draggedCategory === targetId) { setDraggedCategory(null); return; }
    const draggedIndex = categories.findIndex(c => c.id === draggedCategory);
    const targetIndex = categories.findIndex(c => c.id === targetId);
    if (draggedIndex === -1 || targetIndex === -1) return;

    const reordered = [...categories];
    const [moved] = reordered.splice(draggedIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    setCategories(reordered);
    setDraggedCategory(null);

    await Promise.all(reordered.map((cat, idx) => 
      supabase.from('content_categories').update({ position: idx }).eq('id', cat.id)
    ));
  }

  // Dropdown Options functions
  const filteredDropdownOptions = dropdownOptions.filter(o => o.field_name === activeDropdownField);

  async function addDropdownOption() {
    if (!newOptionLabel.trim()) return;
    const maxPosition = filteredDropdownOptions.length > 0 ? Math.max(...filteredDropdownOptions.map(o => o.position || 0)) + 1 : 0;
    await supabase.from('dropdown_options').insert({ field_name: activeDropdownField, label: newOptionLabel.trim(), position: maxPosition, is_active: true });
    setNewOptionLabel('');
    loadDropdownOptions();
  }

  async function toggleOptionActive(option: DropdownOption) {
    await supabase.from('dropdown_options').update({ is_active: !option.is_active }).eq('id', option.id);
    loadDropdownOptions();
  }

  async function confirmDeleteOption() {
    if (!deleteOptionModal.option) return;
    await supabase.from('dropdown_options').delete().eq('id', deleteOptionModal.option.id);
    setDeleteOptionModal({ open: false, option: null });
    loadDropdownOptions();
  }

  async function handleOptionDragEnd(targetId: string) {
    if (!draggedOption || draggedOption === targetId) { setDraggedOption(null); return; }
    const draggedIndex = filteredDropdownOptions.findIndex(o => o.id === draggedOption);
    const targetIndex = filteredDropdownOptions.findIndex(o => o.id === targetId);
    if (draggedIndex === -1 || targetIndex === -1) return;

    const reordered = [...filteredDropdownOptions];
    const [moved] = reordered.splice(draggedIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    
    const updatedAll = dropdownOptions.map(o => {
      if (o.field_name !== activeDropdownField) return o;
      const newIdx = reordered.findIndex(r => r.id === o.id);
      return newIdx >= 0 ? { ...o, position: newIdx } : o;
    });
    setDropdownOptions(updatedAll);
    setDraggedOption(null);

    await Promise.all(reordered.map((opt, idx) => 
      supabase.from('dropdown_options').update({ position: idx }).eq('id', opt.id)
    ));
  }

  // Subscription functions
  async function changePlan() {
    if (!selectedUser || !newPlan) return;
    const fromPlan = selectedUser.subscription_plan || 'free';
    
    const { error: updateError } = await supabase.from('profiles').update({
      subscription_plan: newPlan,
      subscription_status: 'active',
      subscription_started_at: new Date().toISOString(),
    }).eq('id', selectedUser.id);
    
    if (updateError) {
      console.error('Failed to update subscription plan:', updateError);
      alert(`Failed to update subscription: ${updateError.message}`);
      return;
    }
    
    await supabase.from('subscription_history').insert({
      user_id: selectedUser.id,
      action: newPlan === 'free' ? 'downgrade' : fromPlan === 'free' ? 'upgrade' : (PLANS.findIndex(p => p.id === newPlan) > PLANS.findIndex(p => p.id === fromPlan) ? 'upgrade' : 'downgrade'),
      from_plan: fromPlan,
      to_plan: newPlan,
      performed_by: profile?.id,
      notes: changeNotes || null,
    });
    
    setShowChangePlanModal(false);
    setSelectedUser(null);
    setNewPlan('');
    setChangeNotes('');
    loadSubscriptions();
  }

  // Export functions
  async function fetchExportData(type: string) {
    let query;
    switch (type) {
      case 'users': query = supabase.from('profiles').select('*'); break;
      case 'customers': query = supabase.from('customers').select('*'); break;
      case 'tasks': query = supabase.from('tasks').select('*'); break;
      case 'audit_logs': query = supabase.from('audit_logs').select('*'); break;
      default: return [];
    }
    if (dateFrom) query = query.gte('created_at', dateFrom);
    if (dateTo) query = query.lte('created_at', dateTo + 'T23:59:59');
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
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleExport(type: string, format: 'csv' | 'json') {
    setExporting(`${type}-${format}`);
    try {
      const data = await fetchExportData(type);
      const timestamp = new Date().toISOString().split('T')[0];
      if (format === 'json') {
        downloadFile(JSON.stringify(data, null, 2), `${type}_export_${timestamp}.json`, 'application/json');
      } else {
        downloadFile(convertToCSV(data), `${type}_export_${timestamp}.csv`, 'text/csv');
      }
    } finally { setExporting(null); }
  }

  const tabs = [
    { id: 'general' as TabId, label: 'General', icon: SettingsIcon },
    { id: 'integrations' as TabId, label: 'Integrations', icon: Link2 },
    { id: 'categories' as TabId, label: 'Categories', icon: FolderOpen },
    { id: 'dropdowns' as TabId, label: 'Dropdown Options', icon: Tag },
    ...(isAdmin ? [
      { id: 'audit' as TabId, label: 'Audit Logs', icon: ClipboardList },
      { id: 'reports' as TabId, label: 'Reports', icon: BarChart3 },
      { id: 'subscriptions' as TabId, label: 'Subscriptions', icon: CreditCard },
      { id: 'export' as TabId, label: 'Export', icon: Download },
    ] : []),
  ];

  const filteredLogs = logs.filter(log => {
    const matchesSearch = log.action.toLowerCase().includes(logSearch.toLowerCase()) || log.user_name?.toLowerCase().includes(logSearch.toLowerCase());
    const matchesAction = actionFilter === 'all' || log.action.startsWith(actionFilter);
    return matchesSearch && matchesAction;
  });

  const filteredSubUsers = users.filter(u => {
    const matchesSearch = u.name.toLowerCase().includes(subSearch.toLowerCase()) || u.email.toLowerCase().includes(subSearch.toLowerCase());
    const matchesPlan = planFilter === 'all' || (u.subscription_plan || 'free') === planFilter;
    return matchesSearch && matchesPlan;
  });

  const COLORS = ['#0066FF', '#10B981', '#F59E0B', '#EF4444', '#A3A3A3'];
  const actionColors: Record<string, string> = { task: 'bg-blue-50 text-blue-700', user: 'bg-purple-50 text-purple-700', customer: 'bg-green-50 text-green-700', settings: 'bg-amber-50 text-amber-700', content: 'bg-pink-50 text-pink-700' };

  if (loading) return <div className="animate-pulse"><div className="h-8 bg-neutral-200 rounded w-32"></div></div>;

  const zoomIntegration = getIntegration('zoom');
  const trelloIntegration = getIntegration('trello');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-neutral-900">Settings</h1>
        {activeTab === 'general' && (
          <button onClick={saveSettings} disabled={saving}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition-colors ${saved ? 'bg-green-500 text-white' : 'bg-primary-500 text-white hover:bg-primary-600'}`}>
            {saved ? <><Check className="w-4 h-4" /> Saved</> : <><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Changes'}</>}
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-neutral-200">
        <nav className="flex gap-1 -mb-px overflow-x-auto">
          {tabs.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-primary-500 text-primary-600'
                    : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* General Tab */}
      {activeTab === 'general' && (
        <div className="space-y-6 max-w-3xl">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <div className="flex items-center gap-2 mb-4">
              <User className="w-5 h-5 text-neutral-400" />
              <h2 className="font-semibold text-neutral-900">Profile</h2>
            </div>
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 text-2xl font-medium">
                  {profile?.name?.charAt(0) || 'U'}
                </div>
                <div>
                  <p className="font-semibold text-neutral-900">{profile?.name}</p>
                  <p className="text-sm text-neutral-500">{profile?.email}</p>
                  <p className="text-xs text-neutral-400 capitalize mt-1">{profile?.role} - {profile?.status}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <h2 className="font-semibold text-neutral-900 mb-4">Hierarchy Settings</h2>
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">Default Visibility Depth</label>
              <p className="text-sm text-neutral-500 mb-3">How many levels down a leader can see by default</p>
              <input type="number" min={1} max={10} value={hierarchyDepth} onChange={(e) => setHierarchyDepth(parseInt(e.target.value) || 3)}
                className="w-24 px-4 py-2.5 rounded-xl border border-neutral-200" />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <h2 className="font-semibold text-neutral-900 mb-4">Notification Rules</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Task Reminder (hours before due)</label>
                <input type="number" min={1} max={72} value={reminderHours} onChange={(e) => setReminderHours(parseInt(e.target.value) || 24)}
                  className="w-24 px-4 py-2.5 rounded-xl border border-neutral-200" />
              </div>
              <div className="flex items-center gap-3">
                <input type="checkbox" id="overdueDaily" checked={overdueDaily} onChange={(e) => setOverdueDaily(e.target.checked)}
                  className="w-5 h-5 rounded border-neutral-300 text-primary-500" />
                <label htmlFor="overdueDaily" className="text-sm text-neutral-700">Send daily reminders for overdue tasks</label>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <h2 className="font-semibold text-neutral-900 mb-4">Action Icon Sizes</h2>
            <p className="text-sm text-neutral-500 mb-4">Customize the size of action icons (Phone, Email, WhatsApp, etc.) for different devices.</p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Mobile (below 768px)</label>
                <div className="flex items-center gap-4">
                  <select value={iconSizes.mobile} onChange={(e) => setIconSizes({ ...iconSizes, mobile: parseInt(e.target.value) })}
                    className="px-4 py-2.5 rounded-xl border border-neutral-200">
                    {SIZE_OPTIONS.map(size => (<option key={size} value={size}>{size}px</option>))}
                  </select>
                  <div className="flex items-center justify-center bg-neutral-100 rounded-xl" style={{ width: iconSizes.mobile, height: iconSizes.mobile }}>
                    <Phone style={{ width: iconSizes.mobile * 0.4, height: iconSizes.mobile * 0.4 }} className="text-blue-500" />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Tablet (768px - 1024px)</label>
                <div className="flex items-center gap-4">
                  <select value={iconSizes.tablet} onChange={(e) => setIconSizes({ ...iconSizes, tablet: parseInt(e.target.value) })}
                    className="px-4 py-2.5 rounded-xl border border-neutral-200">
                    {[32, 48, 64, 80, 96].map(size => (<option key={size} value={size}>{size}px</option>))}
                  </select>
                  <div className="flex items-center justify-center bg-neutral-100 rounded-xl" style={{ width: iconSizes.tablet, height: iconSizes.tablet }}>
                    <Phone style={{ width: iconSizes.tablet * 0.4, height: iconSizes.tablet * 0.4 }} className="text-blue-500" />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Desktop (above 1024px)</label>
                <div className="flex items-center gap-4">
                  <select value={iconSizes.desktop} onChange={(e) => setIconSizes({ ...iconSizes, desktop: parseInt(e.target.value) })}
                    className="px-4 py-2.5 rounded-xl border border-neutral-200">
                    {[24, 32, 40, 48, 56].map(size => (<option key={size} value={size}>{size}px</option>))}
                  </select>
                  <div className="flex items-center justify-center bg-neutral-100 rounded-xl" style={{ width: iconSizes.desktop, height: iconSizes.desktop }}>
                    <Phone style={{ width: iconSizes.desktop * 0.5, height: iconSizes.desktop * 0.5 }} className="text-blue-500" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <h2 className="font-semibold text-neutral-900 mb-4">Legal & Compliance</h2>
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">Disclaimer Text</label>
              <textarea value={disclaimer} onChange={(e) => setDisclaimer(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-neutral-200 h-32" placeholder="Enter your legal disclaimer text..." />
            </div>
          </div>
        </div>
      )}

      {/* Integrations Tab */}
      {activeTab === 'integrations' && (
        <div className="space-y-4 max-w-3xl">
          {/* Zoom */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center"><Video className="w-5 h-5 text-blue-600" /></div>
                <div>
                  <p className="font-medium text-neutral-900">Zoom</p>
                  <p className="text-sm text-neutral-500">{zoomIntegration ? zoomIntegration.provider_email : 'Schedule meetings from tasks'}</p>
                </div>
              </div>
              {zoomIntegration ? (
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-green-50 text-green-700 text-sm rounded-full">Connected</span>
                  <button onClick={() => disconnectProvider('zoom')} className="p-2 text-neutral-400 hover:text-red-600 rounded-lg"><Unlink className="w-4 h-4" /></button>
                </div>
              ) : (
                <button onClick={() => connectProvider('zoom')} disabled={connectingProvider === 'zoom'}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white text-sm rounded-lg hover:bg-blue-600 disabled:opacity-50">
                  {connectingProvider === 'zoom' ? <><RefreshCw className="w-4 h-4 animate-spin" /> Connecting...</> : <><ExternalLink className="w-4 h-4" /> Connect</>}
                </button>
              )}
            </div>
          </div>

          {/* Trello */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-sky-100 rounded-lg flex items-center justify-center"><Trello className="w-5 h-5 text-sky-600" /></div>
                <div>
                  <p className="font-medium text-neutral-900">Trello</p>
                  <p className="text-sm text-neutral-500">{trelloIntegration ? trelloIntegration.provider_email : 'Sync tasks with Trello'}</p>
                </div>
              </div>
              {trelloIntegration ? (
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-green-50 text-green-700 text-sm rounded-full">Connected</span>
                  <button onClick={() => disconnectProvider('trello')} className="p-2 text-neutral-400 hover:text-red-600 rounded-lg"><Unlink className="w-4 h-4" /></button>
                </div>
              ) : (
                <button onClick={() => connectProvider('trello')} disabled={connectingProvider === 'trello'}
                  className="flex items-center gap-2 px-4 py-2 bg-sky-500 text-white text-sm rounded-lg hover:bg-sky-600 disabled:opacity-50">
                  {connectingProvider === 'trello' ? <><RefreshCw className="w-4 h-4 animate-spin" /> Connecting...</> : <><ExternalLink className="w-4 h-4" /> Connect</>}
                </button>
              )}
            </div>
            {trelloIntegration && (
              <div className="mt-4 pt-4 border-t border-neutral-200 space-y-4">
                <input type="text" value={trelloApiKey} onChange={(e) => setTrelloApiKey(e.target.value)} placeholder="API Key" className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 text-sm" />
                <input type="password" value={trelloApiToken} onChange={(e) => setTrelloApiToken(e.target.value)} placeholder="API Token" className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 text-sm" />
                <input type="text" value={trelloBoardId} onChange={(e) => setTrelloBoardId(e.target.value)} placeholder="Board ID" className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 text-sm" />
                <div className="flex items-center gap-3">
                  <input type="checkbox" checked={trelloAutoSync} onChange={(e) => setTrelloAutoSync(e.target.checked)} className="w-4 h-4 rounded" />
                  <label className="text-sm text-neutral-700">Auto sync</label>
                </div>
                <button onClick={saveTrelloSettings} className="px-4 py-2 bg-sky-500 text-white text-sm rounded-lg">Save Trello Settings</button>
              </div>
            )}
          </div>

          {/* Telegram */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-sky-100 rounded-lg flex items-center justify-center"><Send className="w-5 h-5 text-sky-600" /></div>
                <div>
                  <p className="font-medium text-neutral-900">Telegram</p>
                  <p className="text-sm text-neutral-500">{getIntegration('telegram') ? 'Bot enabled' : 'Task reminders via bot'}</p>
                </div>
              </div>
              {getIntegration('telegram') ? (
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-green-50 text-green-700 text-sm rounded-full">Connected</span>
                  <button onClick={() => disconnectProvider('telegram')} className="p-2 text-neutral-400 hover:text-red-600 rounded-lg"><Unlink className="w-4 h-4" /></button>
                </div>
              ) : (
                <button onClick={() => connectProvider('telegram')} disabled={connectingProvider === 'telegram'}
                  className="flex items-center gap-2 px-4 py-2 bg-sky-500 text-white text-sm rounded-lg disabled:opacity-50">
                  {connectingProvider === 'telegram' ? <><RefreshCw className="w-4 h-4 animate-spin" /> Connecting...</> : <><ExternalLink className="w-4 h-4" /> Connect</>}
                </button>
              )}
            </div>
            {getIntegration('telegram') && (
              <div className="mt-4 pt-4 border-t border-neutral-200 space-y-4">
                <input type="password" value={telegramBotToken} onChange={(e) => setTelegramBotToken(e.target.value)} placeholder="Bot Token" className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 text-sm" />
                <input type="text" value={telegramChatId} onChange={(e) => setTelegramChatId(e.target.value)} placeholder="Chat ID" className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 text-sm" />
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <input type="checkbox" checked={telegramNotifications.tasks} onChange={(e) => setTelegramNotifications(p => ({ ...p, tasks: e.target.checked }))} className="w-4 h-4 rounded" />
                    <label className="text-sm text-neutral-700">Task notifications</label>
                  </div>
                  <div className="flex items-center gap-3">
                    <input type="checkbox" checked={telegramNotifications.announcements} onChange={(e) => setTelegramNotifications(p => ({ ...p, announcements: e.target.checked }))} className="w-4 h-4 rounded" />
                    <label className="text-sm text-neutral-700">Announcements</label>
                  </div>
                </div>
                <button onClick={saveTelegramSettings} className="px-4 py-2 bg-sky-500 text-white text-sm rounded-lg">Save Telegram Settings</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Categories Tab */}
      {activeTab === 'categories' && (
        <div className="max-w-3xl">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <div className="flex items-center gap-2 mb-4">
              <Tag className="w-5 h-5 text-neutral-400" />
              <h2 className="font-semibold text-neutral-900">Content Categories</h2>
            </div>
            <p className="text-sm text-neutral-500 mb-4">Manage categories for documents, videos, and links. Drag to reorder.</p>
            
            <div className="flex gap-2 mb-4">
              <input type="text" value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder="New category name..."
                className="flex-1 px-4 py-2.5 rounded-xl border border-neutral-200" onKeyDown={(e) => e.key === 'Enter' && addCategory()} />
              <button onClick={addCategory} className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600">
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
            
            <div className="space-y-2">
              {categories.map(cat => (
                <div key={cat.id} className={`flex items-center justify-between p-3 bg-neutral-50 rounded-xl transition-all ${draggedCategory === cat.id ? 'opacity-50 scale-95' : ''}`}
                  draggable onDragStart={() => setDraggedCategory(cat.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => handleDragEnd(cat.id)} onDragEnd={() => setDraggedCategory(null)}>
                  <div className="flex items-center gap-3">
                    <button className="cursor-grab text-neutral-400 hover:text-neutral-600"><GripVertical className="w-4 h-4" /></button>
                    <Tag className="w-4 h-4 text-neutral-400" />
                    <span className="font-medium text-neutral-900">{cat.name}</span>
                    {cat.is_default && <span className="text-xs px-2 py-0.5 bg-neutral-200 text-neutral-600 rounded-full">Default</span>}
                  </div>
                  {!cat.is_default && (
                    <button onClick={() => setDeleteModal({ open: true, category: cat })} className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dropdown Options Tab */}
      {activeTab === 'dropdowns' && (
        <div className="max-w-3xl">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <div className="flex items-center gap-2 mb-4">
              <Tag className="w-5 h-5 text-neutral-400" />
              <h2 className="font-semibold text-neutral-900">Customer Dropdown Options</h2>
            </div>
            <p className="text-sm text-neutral-500 mb-4">Configure dropdown options for customer fields. Drag to reorder.</p>
            
            {/* Field Selector */}
            <div className="flex flex-wrap gap-2 mb-6">
              {DROPDOWN_FIELDS.map(field => (
                <button
                  key={field.id}
                  onClick={() => setActiveDropdownField(field.id)}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                    activeDropdownField === field.id
                      ? 'bg-primary-500 text-white'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                  }`}
                >
                  {field.label}
                </button>
              ))}
            </div>

            {/* Add Option */}
            <div className="flex gap-2 mb-4">
              <input 
                type="text" 
                value={newOptionLabel} 
                onChange={(e) => setNewOptionLabel(e.target.value)} 
                placeholder={`New ${DROPDOWN_FIELDS.find(f => f.id === activeDropdownField)?.label.toLowerCase()} option...`}
                className="flex-1 px-4 py-2.5 rounded-xl border border-neutral-200" 
                onKeyDown={(e) => e.key === 'Enter' && addDropdownOption()} 
              />
              <button onClick={addDropdownOption} className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600">
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
            
            {/* Options List */}
            <div className="space-y-2">
              {filteredDropdownOptions.length === 0 ? (
                <p className="text-center text-neutral-400 py-8">No options for this field yet</p>
              ) : (
                filteredDropdownOptions.map(opt => (
                  <div 
                    key={opt.id} 
                    className={`flex items-center justify-between p-3 rounded-xl transition-all ${
                      draggedOption === opt.id ? 'opacity-50 scale-95' : ''
                    } ${opt.is_active ? 'bg-neutral-50' : 'bg-neutral-100 opacity-60'}`}
                    draggable 
                    onDragStart={() => setDraggedOption(opt.id)} 
                    onDragOver={(e) => e.preventDefault()} 
                    onDrop={() => handleOptionDragEnd(opt.id)} 
                    onDragEnd={() => setDraggedOption(null)}
                  >
                    <div className="flex items-center gap-3">
                      <button className="cursor-grab text-neutral-400 hover:text-neutral-600">
                        <GripVertical className="w-4 h-4" />
                      </button>
                      <span className={`font-medium ${opt.is_active ? 'text-neutral-900' : 'text-neutral-500 line-through'}`}>
                        {opt.label}
                      </span>
                      {!opt.is_active && (
                        <span className="text-xs px-2 py-0.5 bg-neutral-200 text-neutral-500 rounded-full">Inactive</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button 
                        onClick={() => toggleOptionActive(opt)} 
                        className={`p-1.5 rounded-lg ${opt.is_active ? 'text-green-600 hover:bg-green-50' : 'text-neutral-400 hover:bg-neutral-100'}`}
                        title={opt.is_active ? 'Deactivate' : 'Activate'}
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => setDeleteOptionModal({ open: true, option: opt })} 
                        className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Audit Logs Tab */}
      {activeTab === 'audit' && isAdmin && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
              <input type="text" placeholder="Search logs..." value={logSearch} onChange={(e) => setLogSearch(e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-neutral-200" />
            </div>
            <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="px-4 py-2.5 rounded-xl border border-neutral-200">
              <option value="all">All Actions</option>
              {[...new Set(logs.map(l => l.action.split('.')[0]))].map(cat => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-neutral-100">
                    <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Time</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">User</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Action</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Entity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredLogs.slice(0, 50).map(log => (
                    <tr key={log.id} className="hover:bg-neutral-50">
                      <td className="px-6 py-4 text-sm text-neutral-500"><Clock className="w-4 h-4 inline mr-2" />{new Date(log.created_at).toLocaleString()}</td>
                      <td className="px-6 py-4 text-sm font-medium text-neutral-900">{log.user_name}</td>
                      <td className="px-6 py-4"><span className={`px-2.5 py-1 text-xs font-medium rounded-full ${actionColors[log.action.split('.')[0]] || 'bg-neutral-100'}`}>{log.action}</span></td>
                      <td className="px-6 py-4 text-sm text-neutral-500">{log.entity_type || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-sm text-neutral-500 text-center">Showing {Math.min(filteredLogs.length, 50)} of {filteredLogs.length} logs</p>
        </div>
      )}

      {/* Reports Tab */}
      {activeTab === 'reports' && isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <h3 className="font-semibold text-neutral-900 mb-4">Task Status Distribution</h3>
            <div className="space-y-3">
              {taskStats.map((stat, i) => (
                <div key={stat.status} className="flex items-center gap-3">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                  <span className="flex-1 text-sm text-neutral-700 capitalize">{stat.status.replace('_', ' ')}</span>
                  <span className="text-sm font-medium text-neutral-900">{stat.count}</span>
                </div>
              ))}
              {taskStats.length === 0 && <p className="text-neutral-500 text-sm">No tasks yet</p>}
            </div>
          </div>
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <h3 className="font-semibold text-neutral-900 mb-4">Customer Pipeline</h3>
            <div className="space-y-3">
              {customerFunnel.map((stage, i) => (
                <div key={stage.status}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-neutral-700 capitalize">{stage.status}</span>
                    <span className="font-medium text-neutral-900">{stage.count}</span>
                  </div>
                  <div className="w-full bg-neutral-100 rounded-full h-2">
                    <div className="h-2 rounded-full" style={{ width: `${customerFunnel[0]?.count ? (stage.count / customerFunnel[0].count) * 100 : 0}%`, backgroundColor: COLORS[i % COLORS.length] }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <h3 className="font-semibold text-neutral-900 mb-4">Task Completion (7 Days)</h3>
            <div className="flex items-end gap-2 h-40">
              {taskTrend.map((day, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1">
                  <div className="w-full bg-primary-500 rounded-t" style={{ height: `${Math.max(day.completed * 20, 4)}px` }} />
                  <span className="text-xs text-neutral-500">{day.date}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <h3 className="font-semibold text-neutral-900 mb-4">Top Performers</h3>
            {topPerformers.length === 0 ? <p className="text-neutral-500 text-center py-8">No data yet</p> : (
              <div className="space-y-3">
                {topPerformers.map((p, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${i === 0 ? 'bg-amber-100 text-amber-700' : 'bg-neutral-100 text-neutral-500'}`}>{i + 1}</span>
                    <div className="flex-1">
                      <p className="font-medium text-neutral-900">{p.name}</p>
                      <div className="w-full bg-neutral-100 rounded-full h-2 mt-1">
                        <div className="bg-primary-500 h-2 rounded-full" style={{ width: `${(p.tasks / (topPerformers[0]?.tasks || 1)) * 100}%` }} />
                      </div>
                    </div>
                    <span className="text-sm text-neutral-500">{p.tasks}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subscriptions Tab */}
      {activeTab === 'subscriptions' && isAdmin && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PLANS.map(plan => (
              <div key={plan.id} className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
                <div className="flex items-center justify-between mb-4">
                  <span className={`px-3 py-1 text-sm font-medium rounded-full ${planColors[plan.id]}`}>{plan.name}</span>
                  <span className="text-2xl font-bold">{users.filter(u => (u.subscription_plan || 'free') === plan.id).length}</span>
                </div>
                <p className="text-lg font-semibold text-neutral-700">{plan.price}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
              <input type="text" placeholder="Search users..." value={subSearch} onChange={(e) => setSubSearch(e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-neutral-200" />
            </div>
            <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)} className="px-4 py-2.5 rounded-xl border border-neutral-200">
              <option value="all">All Plans</option>
              {PLANS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button onClick={() => setShowHistoryModal(true)} className="flex items-center gap-2 px-4 py-2.5 bg-neutral-100 rounded-xl hover:bg-neutral-200">
              <History className="w-4 h-4" /> History
            </button>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-neutral-100">
                    <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">User</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Plan</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Status</th>
                    <th className="text-right px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredSubUsers.map(user => (
                    <tr key={user.id} className="hover:bg-neutral-50">
                      <td className="px-6 py-4">
                        <p className="font-medium text-neutral-900">{user.name}</p>
                        <p className="text-sm text-neutral-500">{user.email}</p>
                      </td>
                      <td className="px-6 py-4"><span className={`px-2.5 py-1 text-xs font-medium rounded-full ${planColors[user.subscription_plan || 'free']}`}>{(user.subscription_plan || 'free').charAt(0).toUpperCase() + (user.subscription_plan || 'free').slice(1)}</span></td>
                      <td className="px-6 py-4"><span className={`px-2.5 py-1 text-xs font-medium rounded-full ${statusColors[user.subscription_status || 'active']}`}>{user.subscription_status || 'active'}</span></td>
                      <td className="px-6 py-4 text-right">
                        <button onClick={() => { setSelectedUser(user); setNewPlan(user.subscription_plan || 'free'); setShowChangePlanModal(true); }}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-primary-600 hover:bg-primary-50 rounded-lg ml-auto">
                          <CreditCard className="w-4 h-4" /> Change
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Export Tab */}
      {activeTab === 'export' && isAdmin && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <div className="flex items-center gap-2 mb-4"><Calendar className="w-5 h-5 text-neutral-400" /><h2 className="font-semibold">Date Range Filter</h2></div>
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <label className="block text-sm font-medium mb-1">From</label>
                <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" />
              </div>
              <div className="flex-1">
                <label className="block text-sm font-medium mb-1">To</label>
                <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" />
              </div>
              {(dateFrom || dateTo) && <button onClick={() => { setDateFrom(''); setDateTo(''); }} className="self-end px-4 py-2.5 text-neutral-600 hover:bg-neutral-100 rounded-xl">Clear</button>}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { type: 'users', label: 'Users', icon: Users, desc: 'Export user profiles' },
              { type: 'customers', label: 'Customers', icon: UserCircle, desc: 'Export customer records' },
              { type: 'tasks', label: 'Tasks', icon: CheckSquare, desc: 'Export tasks' },
              { type: 'audit_logs', label: 'Audit Logs', icon: ClipboardList, desc: 'Export audit logs' },
            ].map(config => {
              const Icon = config.icon;
              return (
                <div key={config.type} className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-xl bg-primary-50 flex items-center justify-center"><Icon className="w-6 h-6 text-primary-600" /></div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-neutral-900">{config.label}</h3>
                      <p className="text-sm text-neutral-500 mt-1">{config.desc}</p>
                      <div className="flex items-center gap-2 mt-4">
                        <button onClick={() => handleExport(config.type, 'csv')} disabled={exporting === `${config.type}-csv`}
                          className="flex items-center gap-2 px-4 py-2 bg-neutral-100 text-neutral-700 rounded-xl hover:bg-neutral-200 disabled:opacity-50 text-sm">
                          <FileSpreadsheet className="w-4 h-4" /> CSV
                        </button>
                        <button onClick={() => handleExport(config.type, 'json')} disabled={exporting === `${config.type}-json`}
                          className="flex items-center gap-2 px-4 py-2 bg-neutral-100 text-neutral-700 rounded-xl hover:bg-neutral-200 disabled:opacity-50 text-sm">
                          <FileJson className="w-4 h-4" /> JSON
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Delete Category Modal */}
      {deleteModal.open && deleteModal.category && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h2 className="text-lg font-semibold text-neutral-900 mb-2">Delete Category</h2>
            <p className="text-sm text-neutral-600 mb-6">Are you sure you want to delete "{deleteModal.category.name}"?</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteModal({ open: false, category: null })} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
              <button onClick={confirmDeleteCategory} className="px-4 py-2 bg-red-500 text-white rounded-xl hover:bg-red-600">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Option Modal */}
      {deleteOptionModal.open && deleteOptionModal.option && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h2 className="text-lg font-semibold text-neutral-900 mb-2">Delete Option</h2>
            <p className="text-sm text-neutral-600 mb-6">Are you sure you want to delete "{deleteOptionModal.option.label}"?</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteOptionModal({ open: false, option: null })} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
              <button onClick={confirmDeleteOption} className="px-4 py-2 bg-red-500 text-white rounded-xl hover:bg-red-600">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Change Plan Modal */}
      {showChangePlanModal && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
            <div className="flex items-center justify-between p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">Change Plan</h2>
              <button onClick={() => setShowChangePlanModal(false)} className="p-1 text-neutral-400 hover:text-neutral-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="p-4 bg-neutral-50 rounded-xl">
                <p className="font-medium">{selectedUser.name}</p>
                <p className="text-sm text-neutral-500">Current: {(selectedUser.subscription_plan || 'free').charAt(0).toUpperCase() + (selectedUser.subscription_plan || 'free').slice(1)}</p>
              </div>
              <div className="space-y-2">
                {PLANS.map(plan => (
                  <label key={plan.id} className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer ${newPlan === plan.id ? 'border-primary-500 bg-primary-50' : 'border-neutral-200'}`}>
                    <input type="radio" name="plan" value={plan.id} checked={newPlan === plan.id} onChange={(e) => setNewPlan(e.target.value)} className="w-4 h-4" />
                    <div className="flex-1">
                      <p className="font-medium">{plan.name} - {plan.price}</p>
                    </div>
                  </label>
                ))}
              </div>
              <textarea value={changeNotes} onChange={(e) => setChangeNotes(e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 h-20" placeholder="Notes (optional)" />
              <div className="flex justify-end gap-3 pt-4">
                <button onClick={() => setShowChangePlanModal(false)} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={changePlan} disabled={newPlan === (selectedUser.subscription_plan || 'free')} className="px-4 py-2 bg-primary-500 text-white rounded-xl disabled:opacity-50">Update</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">Subscription History</h2>
              <button onClick={() => setShowHistoryModal(false)} className="p-1 text-neutral-400 hover:text-neutral-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {subHistory.length === 0 ? <p className="text-center text-neutral-500 py-8">No history yet</p> : (
                <div className="space-y-3">
                  {subHistory.map(h => (
                    <div key={h.id} className="flex items-start gap-4 p-4 bg-neutral-50 rounded-xl">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${h.action === 'upgrade' ? 'bg-green-100 text-green-600' : 'bg-amber-100 text-amber-600'}`}>
                        {h.action === 'upgrade' ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
                      </div>
                      <div className="flex-1">
                        <p className="font-medium">{h.user?.name || 'Unknown'}</p>
                        <p className="text-sm text-neutral-600">{h.from_plan} to {h.to_plan}</p>
                        <p className="text-xs text-neutral-400 mt-1">{new Date(h.created_at).toLocaleString()}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
