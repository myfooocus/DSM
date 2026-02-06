import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { supabase, Customer, Profile, ContactItem, AddressItem, CustomerType, DropdownOption, SavedFilter, EmailTemplate, CustomerReminder } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Plus, Search, Edit2, Trash2, Phone, Mail, StickyNote, X, MapPin, Upload, Download, FileSpreadsheet, Check, AlertCircle, Share2, UserPlus, LayoutGrid, Table, ChevronUp, ChevronDown, Crown, User, Users, GitMerge, AlertTriangle, Settings2, Columns, Maximize2, Minimize2, Filter, Save, Clock, Bell, FileText, Copy, WifiOff, Zap } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useLayout } from '@/contexts/LayoutContext';
import * as XLSX from 'xlsx';

const LABEL_OPTIONS = {
  email: ['home', 'work', 'other', 'custom'] as const,
  phone: ['mobile', 'home', 'work', 'other', 'custom'] as const,
  address: ['home', 'office', 'other', 'custom'] as const,
};

type ViewMode = 'pipeline' | 'table' | 'duplicates';
type SortField = 'first_name' | 'email' | 'customer_type' | 'status' | 'owner_name' | 'created_at' | 'interest_level' | 'industry';
type SortDirection = 'asc' | 'desc';

function MultiContactInput({ items, onChange, type, placeholder }: { items: ContactItem[]; onChange: (items: ContactItem[]) => void; type: 'email' | 'phone'; placeholder: string; }) {
  const addItem = () => onChange([...items, { value: '', label: type === 'email' ? 'work' : 'mobile' }]);
  const updateItem = (index: number, field: keyof ContactItem, value: string) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [field]: value };
    if (field === 'label' && value !== 'custom') delete updated[index].custom_label;
    onChange(updated);
  };
  const removeItem = (index: number) => onChange(items.filter((_, i) => i !== index));

  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={index} className="flex gap-2 items-center">
          <input type={type === 'email' ? 'email' : 'tel'} value={item.value} onChange={(e) => updateItem(index, 'value', e.target.value)} placeholder={placeholder} className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 text-sm" />
          <select value={item.label} onChange={(e) => updateItem(index, 'label', e.target.value)} className="px-2 py-2 rounded-lg border border-neutral-200 text-xs bg-white">
            {LABEL_OPTIONS[type].map(opt => (<option key={opt} value={opt}>{opt.charAt(0).toUpperCase() + opt.slice(1)}</option>))}
          </select>
          {item.label === 'custom' && (<input type="text" value={item.custom_label || ''} onChange={(e) => updateItem(index, 'custom_label', e.target.value)} placeholder="Label" className="w-20 px-2 py-2 rounded-lg border border-neutral-200 text-xs" />)}
          {items.length > 1 && (<button type="button" onClick={() => removeItem(index)} className="p-1.5 text-neutral-400 hover:text-red-500"><X className="w-4 h-4" /></button>)}
        </div>
      ))}
      <button type="button" onClick={addItem} className="flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700"><Plus className="w-3 h-3" /> Add {type}</button>
    </div>
  );
}

function MultiAddressInput({ items, onChange }: { items: AddressItem[]; onChange: (items: AddressItem[]) => void; }) {
  const addItem = () => onChange([...items, { street: '', city: '', state: '', zip: '', country: '', label: 'home' }]);
  const updateItem = (index: number, field: keyof AddressItem, value: string) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [field]: value };
    if (field === 'label' && value !== 'custom') delete updated[index].custom_label;
    onChange(updated);
  };
  const removeItem = (index: number) => onChange(items.filter((_, i) => i !== index));

  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <div key={index} className="p-3 bg-neutral-50 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <select value={item.label} onChange={(e) => updateItem(index, 'label', e.target.value)} className="px-2 py-1 rounded-lg border border-neutral-200 text-xs bg-white">
              {LABEL_OPTIONS.address.map(opt => (<option key={opt} value={opt}>{opt.charAt(0).toUpperCase() + opt.slice(1)}</option>))}
            </select>
            {items.length > 1 && (<button type="button" onClick={() => removeItem(index)} className="p-1 text-neutral-400 hover:text-red-500"><X className="w-4 h-4" /></button>)}
          </div>
          <input type="text" value={item.street || ''} onChange={(e) => updateItem(index, 'street', e.target.value)} placeholder="Street address" className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input type="text" value={item.city || ''} onChange={(e) => updateItem(index, 'city', e.target.value)} placeholder="City" className="px-3 py-2 rounded-lg border border-neutral-200 text-sm" />
            <input type="text" value={item.state || ''} onChange={(e) => updateItem(index, 'state', e.target.value)} placeholder="State" className="px-3 py-2 rounded-lg border border-neutral-200 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" value={item.zip || ''} onChange={(e) => updateItem(index, 'zip', e.target.value)} placeholder="ZIP" className="px-3 py-2 rounded-lg border border-neutral-200 text-sm" />
            <input type="text" value={item.country || ''} onChange={(e) => updateItem(index, 'country', e.target.value)} placeholder="Country" className="px-3 py-2 rounded-lg border border-neutral-200 text-sm" />
          </div>
        </div>
      ))}
      <button type="button" onClick={addItem} className="flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700"><Plus className="w-3 h-3" /> Add address</button>
    </div>
  );
}

function TypeBadge({ type }: { type: CustomerType }) {
  return type === 'leader' ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
      <Crown className="w-3 h-3" /> Leader
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
      <User className="w-3 h-3" /> Buyer
    </span>
  );
}

function InterestBadge({ level }: { level?: string }) {
  if (!level) return <span className="text-xs text-neutral-400">-</span>;
  const isHot = level.toLowerCase().includes('hot');
  const isWarm = level.toLowerCase().includes('warm');
  const isCold = level.toLowerCase().includes('cold');
  const colors = isHot ? 'bg-red-100 text-red-700' : isWarm ? 'bg-orange-100 text-orange-700' : isCold ? 'bg-blue-100 text-blue-700' : 'bg-neutral-100 text-neutral-700';
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${colors}`}>{level}</span>;
}

export default function Customers() {
  const { profile, isAdmin, isLeader } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [dropdownOptions, setDropdownOptions] = useState<Record<string, DropdownOption[]>>({});
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [sortField, setSortField] = useState<SortField>('created_at');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [showModal, setShowModal] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [noteText, setNoteText] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [assignToUserId, setAssignToUserId] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [importData, setImportData] = useState<Record<string, string>[]>([]);
  const [importMapping, setImportMapping] = useState<Record<string, string>>({});
  const [importStep, setImportStep] = useState<'upload' | 'mapping' | 'preview'>('upload');
  const [importing, setImporting] = useState(false);
  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);
  const [duplicateMatch, setDuplicateMatch] = useState<Customer | null>(null);
  const [pendingFormData, setPendingFormData] = useState<typeof formData | null>(null);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeCustomers, setMergeCustomers] = useState<[Customer, Customer] | null>(null);
  const [primaryMergeId, setPrimaryMergeId] = useState<string>('');
  const [showColumnSettings, setShowColumnSettings] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>({
    name: true, email: true, phone: true, type: true, status: true,
    interest: true, industry: true, owner: true, created: true
  });
  const isMobile = useIsMobile();
  const { layoutWidth, setLayoutWidth } = useLayout();
  const searchInputRef = useRef<HTMLInputElement>(null);
  
  // Phase 2: Saved Filters, Email Templates, Reminders
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>([]);
  const [showSaveFilterModal, setShowSaveFilterModal] = useState(false);
  const [newFilterName, setNewFilterName] = useState('');
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplate[]>([]);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [showTemplatePickerModal, setShowTemplatePickerModal] = useState(false);
  const [templateForm, setTemplateForm] = useState({ name: '', subject: '', body: '', is_shared: false });
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplate | null>(null);
  const [reminders, setReminders] = useState<CustomerReminder[]>([]);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [reminderForm, setReminderForm] = useState({ title: '', description: '', remind_at: '' });
  const [toast, setToast] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  // Show toast notification
  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2500); };

  // Offline detection
  useEffect(() => {
    const handleOnline = () => { setIsOffline(false); showToast('Back online! Syncing...'); loadData(); };
    const handleOffline = () => { setIsOffline(true); showToast('You are offline. Using cached data.'); };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => { window.removeEventListener('online', handleOnline); window.removeEventListener('offline', handleOffline); };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in an input/textarea/select
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) {
        if (e.key === 'Escape') {
          (e.target as HTMLElement).blur();
        }
        return;
      }
      
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        resetForm();
        setShowModal(true);
      } else if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setShowModal(false);
        setShowNoteModal(false);
        setShowAssignModal(false);
        setShowImportModal(false);
        setShowMergeModal(false);
        setShowColumnSettings(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  const [formData, setFormData] = useState({
    first_name: '', last_name: '', emails: [{ value: '', label: 'work' }] as ContactItem[], phones: [{ value: '', label: 'mobile' }] as ContactItem[], addresses: [] as AddressItem[], status: 'lead' as Customer['status'], customer_type: 'buyer' as CustomerType, source: '', interest_level: '', preferred_contact: '', industry: '', follow_up_frequency: '', is_shared: false, owner_id: '',
  });

  const canImportExport = profile?.role === 'admin' || profile?.can_import_export;
  const activeUsers = users.filter(u => !u.deleted_at);

  useEffect(() => { loadData(); loadDropdownOptions(); loadSavedFilters(); loadEmailTemplates(); loadReminders(); }, [profile]);

  async function loadSavedFilters() {
    if (!profile) return;
    const { data } = await supabase.from('saved_filters').select('*').eq('user_id', profile.id).order('created_at', { ascending: false });
    setSavedFilters(data || []);
  }

  async function loadEmailTemplates() {
    const { data } = await supabase.from('email_templates').select('*').order('created_at', { ascending: false });
    setEmailTemplates(data || []);
  }

  async function loadReminders() {
    if (!profile) return;
    const { data } = await supabase.from('customer_reminders').select('*').eq('user_id', profile.id).eq('is_completed', false).order('remind_at');
    setReminders(data || []);
  }

  async function saveFilter() {
    if (!profile || !newFilterName.trim()) return;
    await supabase.from('saved_filters').insert({
      user_id: profile.id,
      name: newFilterName,
      filters: { search, status: statusFilter, type: typeFilter, owner: ownerFilter }
    });
    setNewFilterName('');
    setShowSaveFilterModal(false);
    loadSavedFilters();
  }

  async function applyFilter(filter: SavedFilter) {
    setSearch(filter.filters.search || '');
    setStatusFilter(filter.filters.status || 'all');
    setTypeFilter(filter.filters.type || 'all');
    setOwnerFilter(filter.filters.owner || 'all');
  }

  async function deleteFilter(id: string) {
    await supabase.from('saved_filters').delete().eq('id', id);
    loadSavedFilters();
  }

  async function saveTemplate() {
    if (!profile || !templateForm.name.trim()) return;
    if (editingTemplate) {
      await supabase.from('email_templates').update(templateForm).eq('id', editingTemplate.id);
    } else {
      await supabase.from('email_templates').insert({ ...templateForm, user_id: profile.id });
    }
    setTemplateForm({ name: '', subject: '', body: '', is_shared: false });
    setEditingTemplate(null);
    setShowTemplateModal(false);
    loadEmailTemplates();
  }

  async function deleteTemplate(id: string) {
    await supabase.from('email_templates').delete().eq('id', id);
    loadEmailTemplates();
  }

  function useTemplate(template: EmailTemplate, emails: string[]) {
    const mailtoUrl = `mailto:${emails.join(',')}?subject=${encodeURIComponent(template.subject)}&body=${encodeURIComponent(template.body)}`;
    const link = document.createElement('a');
    link.href = mailtoUrl;
    link.click();
    setShowTemplatePickerModal(false);
  }

  async function saveReminder() {
    if (!profile || !selectedCustomer || !reminderForm.title.trim()) return;
    await supabase.from('customer_reminders').insert({
      customer_id: selectedCustomer.id,
      user_id: profile.id,
      title: reminderForm.title,
      description: reminderForm.description,
      remind_at: reminderForm.remind_at || new Date().toISOString()
    });
    setReminderForm({ title: '', description: '', remind_at: '' });
    setShowReminderModal(false);
    loadReminders();
  }

  async function completeReminder(id: string) {
    await supabase.from('customer_reminders').update({ is_completed: true }).eq('id', id);
    loadReminders();
  }

  async function loadDropdownOptions() {
    const { data } = await supabase.from('dropdown_options').select('*').eq('is_active', true).order('position');
    const grouped: Record<string, DropdownOption[]> = {};
    (data || []).forEach(opt => {
      if (!grouped[opt.field_name]) grouped[opt.field_name] = [];
      grouped[opt.field_name].push(opt);
    });
    setDropdownOptions(grouped);
  }

  function getDownlineIds(userId: string, allUsers: Profile[]): string[] {
    const direct = allUsers.filter(u => u.upline_id === userId).map(u => u.id);
    const nested = direct.flatMap(id => getDownlineIds(id, allUsers));
    return [...direct, ...nested];
  }

  async function loadData() {
    if (!profile) return;
    try {
      const { data: usersData } = await supabase.from('profiles').select('*');
      const allUsers = usersData || [];
      setUsers(allUsers);

      let query = supabase.from('customers').select('*').order('created_at', { ascending: false });
      
      if (profile.role === 'member') {
        const { data } = await query;
        const visible = (data || []).filter(c => c.owner_id === profile.id || c.is_shared);
        const processed = visible.map(c => ({ ...c, emails: c.emails || [], phones: c.phones || [], addresses: c.addresses || [], customer_type: c.customer_type || 'buyer', owner_name: allUsers.find(u => u.id === c.owner_id)?.name || 'Unknown' }));
        setCustomers(processed);
        localStorage.setItem('crm_customers_cache', JSON.stringify(processed));
      } else if (profile.role === 'leader') {
        const downlineIds = getDownlineIds(profile.id, allUsers);
        const allowedIds = [profile.id, ...downlineIds];
        const { data } = await query;
        const visible = (data || []).filter(c => allowedIds.includes(c.owner_id) || c.is_shared);
        const processed = visible.map(c => ({ ...c, emails: c.emails || [], phones: c.phones || [], addresses: c.addresses || [], customer_type: c.customer_type || 'buyer', owner_name: allUsers.find(u => u.id === c.owner_id)?.name || 'Unknown' }));
        setCustomers(processed);
        localStorage.setItem('crm_customers_cache', JSON.stringify(processed));
      } else {
        const { data } = await query;
        const processed = (data || []).map(c => ({ ...c, emails: c.emails || [], phones: c.phones || [], addresses: c.addresses || [], customer_type: c.customer_type || 'buyer', owner_name: allUsers.find(u => u.id === c.owner_id)?.name || 'Unknown' }));
        setCustomers(processed);
        localStorage.setItem('crm_customers_cache', JSON.stringify(processed));
      }
    } catch (err) {
      // Offline fallback - load from cache
      const cached = localStorage.getItem('crm_customers_cache');
      if (cached) {
        setCustomers(JSON.parse(cached));
        showToast('Loaded from offline cache');
      }
    } finally { setLoading(false); }
  }

  const filtered = useMemo(() => {
    let result = customers.filter(c => {
      const name = `${c.first_name} ${c.last_name}`.toLowerCase();
      const emailMatch = c.emails?.some(e => e.value.toLowerCase().includes(search.toLowerCase()));
      const matchesSearch = name.includes(search.toLowerCase()) || emailMatch;
      const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
      const matchesType = typeFilter === 'all' || c.customer_type === typeFilter;
      const matchesOwner = ownerFilter === 'all' || c.owner_id === ownerFilter;
      return matchesSearch && matchesStatus && matchesType && matchesOwner;
    });

    // Apply sorting for table view
    if (viewMode === 'table') {
      result = [...result].sort((a, b) => {
        let aVal: string | number = '', bVal: string | number = '';
        switch (sortField) {
          case 'first_name': aVal = `${a.first_name} ${a.last_name}`; bVal = `${b.first_name} ${b.last_name}`; break;
          case 'email': aVal = a.emails?.[0]?.value || a.email || ''; bVal = b.emails?.[0]?.value || b.email || ''; break;
          case 'customer_type': aVal = a.customer_type || 'buyer'; bVal = b.customer_type || 'buyer'; break;
          case 'status': aVal = a.status; bVal = b.status; break;
          case 'owner_name': aVal = a.owner_name || ''; bVal = b.owner_name || ''; break;
          case 'created_at': aVal = new Date(a.created_at).getTime(); bVal = new Date(b.created_at).getTime(); break;
          case 'interest_level': aVal = a.interest_level || ''; bVal = b.interest_level || ''; break;
          case 'industry': aVal = a.industry || ''; bVal = b.industry || ''; break;
        }
        if (typeof aVal === 'string') aVal = aVal.toLowerCase();
        if (typeof bVal === 'string') bVal = bVal.toLowerCase();
        if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return result;
  }, [customers, search, statusFilter, typeFilter, ownerFilter, viewMode, sortField, sortDirection]);

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDirection(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  }

  function checkForDuplicates(emails: ContactItem[], phones: ContactItem[], excludeId?: string): Customer | null {
    const emailValues = emails.map(e => e.value.toLowerCase().trim()).filter(Boolean);
    const phoneValues = phones.map(p => p.value.replace(/\D/g, '')).filter(Boolean);
    
    for (const c of customers) {
      if (excludeId && c.id === excludeId) continue;
      const cEmails = (c.emails || []).map(e => e.value.toLowerCase().trim());
      const cPhones = (c.phones || []).map(p => p.value.replace(/\D/g, ''));
      if (c.email) cEmails.push(c.email.toLowerCase().trim());
      if (c.phone) cPhones.push(c.phone.replace(/\D/g, ''));
      
      for (const email of emailValues) {
        if (cEmails.includes(email)) return c;
      }
      for (const phone of phoneValues) {
        if (phone && cPhones.includes(phone)) return c;
      }
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    alert('Submit clicked! Profile: ' + (profile?.id || 'NONE'));
    console.log('handleSubmit called, profile:', profile?.id);
    if (!profile) { showToast('Error: No profile'); return; }
    const cleanEmails = formData.emails.filter(e => e.value.trim());
    const cleanPhones = formData.phones.filter(p => p.value.trim());
    
    // Check for duplicates
    const duplicate = checkForDuplicates(cleanEmails, cleanPhones, selectedCustomer?.id);
    console.log('Duplicate check:', duplicate, 'showDuplicateWarning:', showDuplicateWarning);
    if (duplicate && !showDuplicateWarning) {
      setDuplicateMatch(duplicate);
      setPendingFormData(formData);
      setShowDuplicateWarning(true);
      return;
    }
    
    await saveCustomer(formData);
  }

  async function saveCustomer(data: typeof formData) {
    if (!profile) return;
    const cleanEmails = data.emails.filter(e => e.value.trim());
    const cleanPhones = data.phones.filter(p => p.value.trim());
    const cleanAddresses = data.addresses.filter(a => a.street?.trim() || a.city?.trim());
    
    const saveData = {
      first_name: data.first_name, last_name: data.last_name, email: cleanEmails[0]?.value || null, phone: cleanPhones[0]?.value || null,
      emails: cleanEmails, phones: cleanPhones, addresses: cleanAddresses, status: data.status, customer_type: data.customer_type, 
      source: data.source || null, interest_level: data.interest_level || null, preferred_contact: data.preferred_contact || null, 
      industry: data.industry || null, follow_up_frequency: data.follow_up_frequency || null, is_shared: data.is_shared,
      owner_id: isAdmin && data.owner_id ? data.owner_id : (selectedCustomer?.owner_id || profile.id),
    };
    
    if (selectedCustomer) {
      console.log('Updating customer:', selectedCustomer.id, 'with data:', saveData);
      const { error, data: result } = await supabase.from('customers').update(saveData).eq('id', selectedCustomer.id).select();
      console.log('Update result:', result, 'error:', error);
      if (error) {
        showToast(`Error: ${error.message}`);
        return;
      }
      if (!result || result.length === 0) {
        showToast('Update failed: No rows affected (permission issue?)');
        return;
      }
      showToast(`✓ Updated: ${result[0].first_name} ${result[0].last_name}`);
    } else {
      const { error } = await supabase.from('customers').insert(saveData);
      if (error) {
        showToast(`Error: ${error.message}`);
        console.error('Insert error:', error);
        return;
      }
      showToast('✓ Customer added');
    }
    setShowModal(false);
    setShowDuplicateWarning(false);
    setPendingFormData(null);
    setDuplicateMatch(null);
    resetForm();
    await loadData();
  }

  async function proceedWithDuplicate() {
    if (pendingFormData) {
      await saveCustomer(pendingFormData);
    }
  }

  async function toggleShared(c: Customer) {
    await supabase.from('customers').update({ is_shared: !c.is_shared }).eq('id', c.id);
    loadData();
  }

  async function bulkAssign() {
    if (!assignToUserId || selectedIds.size === 0) return;
    await supabase.from('customers').update({ owner_id: assignToUserId }).in('id', Array.from(selectedIds));
    setSelectedIds(new Set());
    setShowAssignModal(false);
    setAssignToUserId('');
    loadData();
  }

  function toggleSelect(id: string) {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) newSet.delete(id); else newSet.add(id);
    setSelectedIds(newSet);
  }

  function toggleSelectAll() {
    if (selectedIds.size === filtered.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(filtered.map(c => c.id)));
  }

  async function addNote() {
    if (!selectedCustomer || !noteText.trim() || !profile) return;
    const notes = [...(selectedCustomer.notes || []), { date: new Date().toISOString(), note: noteText, user_id: profile.id }];
    await supabase.from('customers').update({ notes }).eq('id', selectedCustomer.id);
    setShowNoteModal(false);
    setNoteText('');
    loadData();
  }

  async function deleteCustomer(id: string) {
    if (!confirm('Delete this customer?')) return;
    await supabase.from('customers').delete().eq('id', id);
    loadData();
  }

  // Find duplicate groups
  const duplicateGroups = useMemo(() => {
    const groups: Customer[][] = [];
    const processed = new Set<string>();
    
    for (const c of customers) {
      if (processed.has(c.id)) continue;
      
      const cEmails = (c.emails || []).map(e => e.value.toLowerCase().trim()).filter(Boolean);
      const cPhones = (c.phones || []).map(p => p.value.replace(/\D/g, '')).filter(Boolean);
      if (c.email) cEmails.push(c.email.toLowerCase().trim());
      if (c.phone) cPhones.push(c.phone.replace(/\D/g, ''));
      
      const matches = customers.filter(other => {
        if (other.id === c.id || processed.has(other.id)) return false;
        const oEmails = (other.emails || []).map(e => e.value.toLowerCase().trim()).filter(Boolean);
        const oPhones = (other.phones || []).map(p => p.value.replace(/\D/g, '')).filter(Boolean);
        if (other.email) oEmails.push(other.email.toLowerCase().trim());
        if (other.phone) oPhones.push(other.phone.replace(/\D/g, ''));
        
        return cEmails.some(e => oEmails.includes(e)) || cPhones.some(p => p && oPhones.includes(p));
      });
      
      if (matches.length > 0) {
        const group = [c, ...matches];
        group.forEach(m => processed.add(m.id));
        groups.push(group);
      }
    }
    return groups;
  }, [customers]);

  function openMergeModal(group: Customer[]) {
    if (group.length >= 2) {
      setMergeCustomers([group[0], group[1]]);
      setPrimaryMergeId(group[0].id);
      setShowMergeModal(true);
    }
  }

  async function performMerge() {
    if (!mergeCustomers || !primaryMergeId) return;
    const [a, b] = mergeCustomers;
    const primary = primaryMergeId === a.id ? a : b;
    const secondary = primaryMergeId === a.id ? b : a;
    
    // Combine emails (dedupe by value)
    const allEmails = [...(primary.emails || []), ...(secondary.emails || [])];
    const uniqueEmails: ContactItem[] = [];
    const seenEmails = new Set<string>();
    for (const e of allEmails) {
      const key = e.value.toLowerCase().trim();
      if (key && !seenEmails.has(key)) {
        seenEmails.add(key);
        uniqueEmails.push(e);
      }
    }
    
    // Combine phones (dedupe by normalized value)
    const allPhones = [...(primary.phones || []), ...(secondary.phones || [])];
    const uniquePhones: ContactItem[] = [];
    const seenPhones = new Set<string>();
    for (const p of allPhones) {
      const key = p.value.replace(/\D/g, '');
      if (key && !seenPhones.has(key)) {
        seenPhones.add(key);
        uniquePhones.push(p);
      }
    }
    
    // Combine addresses
    const allAddresses = [...(primary.addresses || []), ...(secondary.addresses || [])];
    
    // Combine notes
    const allNotes = [...(primary.notes || []), ...(secondary.notes || [])];
    
    // Combine tags
    const allTags = [...new Set([...(primary.tags || []), ...(secondary.tags || [])])];
    
    // Update primary with merged data
    await supabase.from('customers').update({
      emails: uniqueEmails,
      phones: uniquePhones,
      addresses: allAddresses,
      notes: allNotes,
      tags: allTags,
      email: uniqueEmails[0]?.value || primary.email,
      phone: uniquePhones[0]?.value || primary.phone,
    }).eq('id', primary.id);
    
    // Delete secondary
    await supabase.from('customers').delete().eq('id', secondary.id);
    
    setShowMergeModal(false);
    setMergeCustomers(null);
    setPrimaryMergeId('');
    loadData();
  }

  function exportToExcel(mode: 'all' | 'filtered' | 'selected' = 'all') {
    let dataToExport = customers;
    if (mode === 'filtered') dataToExport = filtered;
    else if (mode === 'selected') dataToExport = customers.filter(c => selectedIds.has(c.id));
    
    const exportData = dataToExport.map(c => ({
      'First Name': c.first_name, 'Last Name': c.last_name || '', 'Email': c.emails?.[0]?.value || c.email || '', 'Phone': c.phones?.[0]?.value || c.phone || '',
      'Type': c.customer_type || 'buyer', 'Status': c.status, 'Tags': c.tags?.join(', ') || '', 'Owner': c.owner_name || '', 'Shared': c.is_shared ? 'Yes' : 'No',
      'Street': c.addresses?.[0]?.street || '', 'City': c.addresses?.[0]?.city || '', 'State': c.addresses?.[0]?.state || '', 'ZIP': c.addresses?.[0]?.zip || '', 'Country': c.addresses?.[0]?.country || '', 'Source': c.source || '',
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Customers');
    XLSX.writeFile(wb, `customers_export_${new Date().toISOString().split('T')[0]}.xlsx`);
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const data = evt.target?.result;
      const workbook = XLSX.read(data, { type: 'binary' });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json<Record<string, string>>(sheet);
      setImportData(jsonData);
      const columns = jsonData.length > 0 ? Object.keys(jsonData[0]) : [];
      const autoMapping: Record<string, string> = {};
      columns.forEach(col => {
        const lowerCol = col.toLowerCase().replace(/[_\s]/g, '');
        if (lowerCol.includes('firstname') || lowerCol === 'first') autoMapping[col] = 'first_name';
        else if (lowerCol.includes('lastname') || lowerCol === 'last') autoMapping[col] = 'last_name';
        else if (lowerCol.includes('email')) autoMapping[col] = 'email';
        else if (lowerCol.includes('phone') || lowerCol.includes('mobile')) autoMapping[col] = 'phone';
        else if (lowerCol.includes('type')) autoMapping[col] = 'customer_type';
        else if (lowerCol.includes('status')) autoMapping[col] = 'status';
        else if (lowerCol.includes('tag')) autoMapping[col] = 'tags';
        else if (lowerCol.includes('street') || lowerCol.includes('address')) autoMapping[col] = 'street';
        else if (lowerCol.includes('city')) autoMapping[col] = 'city';
        else if (lowerCol.includes('state') || lowerCol.includes('province')) autoMapping[col] = 'state';
        else if (lowerCol.includes('zip') || lowerCol.includes('postal')) autoMapping[col] = 'zip';
        else if (lowerCol.includes('country')) autoMapping[col] = 'country';
      });
      setImportMapping(autoMapping);
      setImportStep('mapping');
    };
    reader.readAsBinaryString(file);
  }

  async function performImport() {
    if (!profile) return;
    setImporting(true);
    try {
      const reverseMapping: Record<string, string> = {};
      Object.entries(importMapping).forEach(([col, field]) => { if (field) reverseMapping[field] = col; });
      
      const toInsert = importData.map(row => {
        const address: AddressItem = { label: 'home' };
        if (reverseMapping.street) address.street = row[reverseMapping.street] || '';
        if (reverseMapping.city) address.city = row[reverseMapping.city] || '';
        if (reverseMapping.state) address.state = row[reverseMapping.state] || '';
        if (reverseMapping.zip) address.zip = row[reverseMapping.zip] || '';
        if (reverseMapping.country) address.country = row[reverseMapping.country] || '';
        
        const email = reverseMapping.email ? row[reverseMapping.email] : '';
        const phone = reverseMapping.phone ? row[reverseMapping.phone] : '';
        const tagsStr = reverseMapping.tags ? row[reverseMapping.tags] : '';
        const tags = tagsStr ? tagsStr.split(',').map(t => t.trim()).filter(Boolean) : [];
        
        let status = (reverseMapping.status ? row[reverseMapping.status] : 'lead').toLowerCase() as Customer['status'];
        if (!['lead', 'contacted', 'interested', 'customer', 'inactive'].includes(status)) status = 'lead';

        let customer_type = (reverseMapping.customer_type ? row[reverseMapping.customer_type] : 'buyer').toLowerCase() as CustomerType;
        if (!['buyer', 'leader'].includes(customer_type)) customer_type = 'buyer';

        return {
          first_name: reverseMapping.first_name ? row[reverseMapping.first_name] || 'Unknown' : 'Unknown', last_name: reverseMapping.last_name ? row[reverseMapping.last_name] : '',
          email: email || null, phone: phone || null, emails: email ? [{ value: email, label: 'work' }] : [], phones: phone ? [{ value: phone, label: 'mobile' }] : [],
          addresses: address.street || address.city ? [address] : [], tags, status, customer_type, owner_id: profile.id, is_shared: false,
        };
      });

      const { error } = await supabase.from('customers').insert(toInsert);
      if (error) throw error;
      
      setShowImportModal(false);
      setImportStep('upload');
      setImportData([]);
      setImportMapping({});
      loadData();
    } catch (err) {
      alert('Import failed: ' + (err as Error).message);
    } finally {
      setImporting(false);
    }
  }

  function resetForm() {
    setFormData({ first_name: '', last_name: '', emails: [{ value: '', label: 'work' }], phones: [{ value: '', label: 'mobile' }], addresses: [], status: 'lead', customer_type: 'buyer', source: '', interest_level: '', preferred_contact: '', industry: '', follow_up_frequency: '', is_shared: false, owner_id: '' });
    setSelectedCustomer(null);
  }

  function openEdit(c: Customer) {
    setSelectedCustomer(c);
    setFormData({
      first_name: c.first_name, last_name: c.last_name || '', emails: c.emails?.length ? c.emails : [{ value: c.email || '', label: 'work' }],
      phones: c.phones?.length ? c.phones : [{ value: c.phone || '', label: 'mobile' }], addresses: c.addresses || [], status: c.status, customer_type: c.customer_type || 'buyer', 
      source: c.source || '', interest_level: c.interest_level || '', preferred_contact: c.preferred_contact || '', 
      industry: c.industry || '', follow_up_frequency: c.follow_up_frequency || '', is_shared: c.is_shared || false, owner_id: c.owner_id,
    });
    setShowModal(true);
  }

  function openWhatsApp(phone: string) { window.open(`https://wa.me/${phone.replace(/\D/g, '')}`, '_blank'); }
  function openCall(phone: string) { const link = document.createElement('a'); link.href = `tel:${phone}`; link.click(); }
  function openEmail(email: string) { const link = document.createElement('a'); link.href = `mailto:${email}`; link.click(); }

  const statusColors: Record<string, string> = {
    lead: 'bg-neutral-100 text-neutral-700', contacted: 'bg-blue-50 text-blue-700', interested: 'bg-purple-50 text-purple-700', customer: 'bg-green-50 text-green-700', inactive: 'bg-red-50 text-red-700',
  };

  const getPrimaryPhone = (c: Customer) => c.phones?.[0]?.value || c.phone;
  const getPrimaryEmail = (c: Customer) => c.emails?.[0]?.value || c.email;

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ChevronUp className="w-4 h-4 text-neutral-300" />;
    return sortDirection === 'asc' ? <ChevronUp className="w-4 h-4 text-primary-600" /> : <ChevronDown className="w-4 h-4 text-primary-600" />;
  };

  if (loading) return <div className="animate-pulse"><div className="h-8 bg-neutral-200 rounded w-32"></div></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-neutral-900">Customers</h1>
          {isOffline && (
            <span className="flex items-center gap-1 px-2 py-1 bg-amber-100 text-amber-700 rounded-lg text-xs font-medium">
              <WifiOff className="w-3 h-3" /> Offline
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* View Toggle */}
          <div className="flex items-center bg-neutral-100 rounded-xl p-1">
            <button onClick={() => setViewMode('pipeline')} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${viewMode === 'pipeline' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'}`}>
              <LayoutGrid className="w-4 h-4" /> Pipeline
            </button>
            <button onClick={() => setViewMode('table')} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${viewMode === 'table' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'}`}>
              <Table className="w-4 h-4" /> Table
            </button>
            <button onClick={() => setViewMode('duplicates')} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${viewMode === 'duplicates' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'}`}>
              <Users className="w-4 h-4" /> Duplicates {duplicateGroups.length > 0 && <span className="ml-1 px-1.5 py-0.5 text-xs bg-amber-100 text-amber-700 rounded-full">{duplicateGroups.length}</span>}
            </button>
          </div>
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-neutral-500">{selectedIds.size} selected</span>
              <button 
                onClick={() => setShowTemplatePickerModal(true)} 
                className="flex items-center gap-2 px-3 py-2 bg-red-500 text-white rounded-xl hover:bg-red-600 text-sm"
              >
                <Mail className="w-4 h-4" /> Email
              </button>
              {isAdmin && (
                <button onClick={() => setShowAssignModal(true)} className="flex items-center gap-2 px-3 py-2 bg-blue-500 text-white rounded-xl hover:bg-blue-600 text-sm">
                  <UserPlus className="w-4 h-4" /> Assign
                </button>
              )}
              <button onClick={() => setSelectedIds(new Set())} className="p-2 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {/* Email Templates */}
          <button onClick={() => setShowTemplateModal(true)} className="flex items-center gap-2 px-4 py-2.5 border border-neutral-200 text-neutral-700 rounded-xl hover:bg-neutral-50">
            <FileText className="w-4 h-4" /> Templates
          </button>
          {canImportExport && (
            <>
              <button onClick={() => { setShowImportModal(true); setImportStep('upload'); }} className="flex items-center gap-2 px-4 py-2.5 border border-neutral-200 text-neutral-700 rounded-xl hover:bg-neutral-50"><Upload className="w-4 h-4" /> Import</button>
              <div className="relative group">
                <button className="flex items-center gap-2 px-4 py-2.5 border border-neutral-200 text-neutral-700 rounded-xl hover:bg-neutral-50"><Download className="w-4 h-4" /> Export</button>
                <div className="absolute right-0 top-full mt-1 w-44 bg-white rounded-xl border border-neutral-200 shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-20">
                  <button onClick={() => exportToExcel('all')} className="w-full px-4 py-2 text-left text-sm hover:bg-neutral-50 rounded-t-xl">All ({customers.length})</button>
                  <button onClick={() => exportToExcel('filtered')} className="w-full px-4 py-2 text-left text-sm hover:bg-neutral-50">Filtered ({filtered.length})</button>
                  {selectedIds.size > 0 && <button onClick={() => exportToExcel('selected')} className="w-full px-4 py-2 text-left text-sm hover:bg-neutral-50 rounded-b-xl">Selected ({selectedIds.size})</button>}
                </div>
              </div>
            </>
          )}
          <button onClick={() => { resetForm(); setShowModal(true); }} className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600" title="Press N"><Plus className="w-4 h-4" /> Add Customer</button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <input ref={searchInputRef} type="text" placeholder="Search customers... (press /)" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-neutral-200" />
        </div>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="px-4 py-2.5 rounded-xl border border-neutral-200">
          <option value="all">All Types</option>
          <option value="buyer">Buyers</option>
          <option value="leader">Leaders</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-4 py-2.5 rounded-xl border border-neutral-200">
          <option value="all">All Status</option>
          <option value="lead">Lead</option>
          <option value="contacted">Contacted</option>
          <option value="interested">Interested</option>
          <option value="customer">Customer</option>
          <option value="inactive">Inactive</option>
        </select>
        {isAdmin && (
          <select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} className="px-4 py-2.5 rounded-xl border border-neutral-200">
            <option value="all">All Owners</option>
            {activeUsers.map(u => (<option key={u.id} value={u.id}>{u.name}</option>))}
          </select>
        )}
        {/* Saved Filters */}
        <div className="relative group">
          <button className="flex items-center gap-2 px-4 py-2.5 border border-neutral-200 text-neutral-700 rounded-xl hover:bg-neutral-50">
            <Filter className="w-4 h-4" /> Filters {savedFilters.length > 0 && <span className="text-xs bg-primary-100 text-primary-700 px-1.5 rounded-full">{savedFilters.length}</span>}
          </button>
          <div className="absolute left-0 top-full mt-1 w-56 bg-white rounded-xl border border-neutral-200 shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-20">
            <div className="p-2 border-b border-neutral-100">
              <button onClick={() => setShowSaveFilterModal(true)} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-primary-600 hover:bg-primary-50 rounded-lg">
                <Save className="w-4 h-4" /> Save Current Filter
              </button>
            </div>
            {savedFilters.length > 0 ? (
              <div className="py-1 max-h-48 overflow-y-auto">
                {savedFilters.map(f => (
                  <div key={f.id} className="flex items-center justify-between px-3 py-2 hover:bg-neutral-50">
                    <button onClick={() => applyFilter(f)} className="flex-1 text-left text-sm text-neutral-700">{f.name}</button>
                    <button onClick={() => deleteFilter(f.id)} className="p-1 text-neutral-400 hover:text-red-500"><X className="w-3 h-3" /></button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-3 py-4 text-center text-sm text-neutral-400">No saved filters</div>
            )}
          </div>
        </div>
        {/* Reminders Indicator */}
        {reminders.length > 0 && (
          <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 text-amber-700 rounded-xl text-sm">
            <Bell className="w-4 h-4" /> {reminders.length} reminder{reminders.length > 1 ? 's' : ''} pending
          </div>
        )}
      </div>

      {/* Pipeline View */}
      {viewMode === 'pipeline' && (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {['lead', 'contacted', 'interested', 'customer', 'inactive'].map(status => (
            <div key={status} className="bg-white rounded-2xl border border-neutral-100 overflow-hidden">
              <div className={`px-4 py-3 ${statusColors[status]} font-medium text-sm capitalize`}>{status} ({filtered.filter(c => c.status === status).length})</div>
              <div className="p-2 space-y-2 max-h-96 overflow-y-auto">
                {filtered.filter(c => c.status === status).map(c => (
                  <div key={c.id} className={`p-3 rounded-xl transition-colors ${selectedIds.has(c.id) ? 'bg-primary-50 border border-primary-200' : 'bg-neutral-50 hover:bg-neutral-100'}`}>
                    <div className="flex items-start gap-2">
                      {isAdmin && (
                        <input type="checkbox" checked={selectedIds.has(c.id)} onChange={() => toggleSelect(c.id)} className="mt-1 w-4 h-4 rounded border-neutral-300 text-primary-500" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1 flex-wrap">
                          <p className="font-medium text-sm text-neutral-900 truncate">{c.first_name} {c.last_name}</p>
                          {c.is_shared && <Share2 className="w-3 h-3 text-green-500 flex-shrink-0" title="Shared" />}
                        </div>
                        <div className="mt-1"><TypeBadge type={c.customer_type || 'buyer'} /></div>
                        <p className="text-xs text-neutral-500 truncate mt-1">{getPrimaryEmail(c)}</p>
                        {c.addresses?.[0] && (<p className="text-xs text-neutral-400 truncate flex items-center gap-1 mt-0.5"><MapPin className="w-3 h-3" />{c.addresses[0].city}{c.addresses[0].state ? `, ${c.addresses[0].state}` : ''}</p>)}
                        {(isAdmin || isLeader) && c.owner_id !== profile?.id && (<p className="text-xs text-blue-500 mt-0.5">Owner: {c.owner_name}</p>)}
                        <div className="flex items-center gap-2 lg:gap-1 mt-2 flex-wrap">
                          {getPrimaryPhone(c) && (
                            <>
                              <button onClick={() => openCall(getPrimaryPhone(c)!)} className="action-icon-btn text-neutral-400 hover:text-blue-600 hover:bg-blue-50 active:bg-blue-100" title="Call"><Phone className="action-icon-svg" /></button>
                              <button onClick={() => openWhatsApp(getPrimaryPhone(c)!)} className="action-icon-btn text-neutral-400 hover:text-green-600 hover:bg-green-50 active:bg-green-100" title="WhatsApp">
                                <svg className="action-icon-svg" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                              </button>
                            </>
                          )}
                          {getPrimaryEmail(c) && (
                            <button onClick={() => openEmail(getPrimaryEmail(c)!)} className="action-icon-btn text-neutral-400 hover:text-red-600 hover:bg-red-50 active:bg-red-100" title="Email"><Mail className="action-icon-svg" /></button>
                          )}
                          <button onClick={() => { setSelectedCustomer(c); setShowNoteModal(true); }} className="action-icon-btn text-neutral-400 hover:text-amber-600 hover:bg-amber-50 active:bg-amber-100" title="Add Note"><StickyNote className="action-icon-svg" /></button>
                          <button onClick={() => { setSelectedCustomer(c); setShowReminderModal(true); }} className="action-icon-btn text-neutral-400 hover:text-purple-600 hover:bg-purple-50 active:bg-purple-100" title="Add Reminder"><Clock className="action-icon-svg" /></button>
                          <button onClick={() => openEdit(c)} className="action-icon-btn text-neutral-400 hover:text-neutral-600 active:bg-neutral-100"><Edit2 className="action-icon-svg" /></button>
                          {isAdmin && (<button onClick={() => toggleShared(c)} className={`action-icon-btn ${c.is_shared ? 'text-green-500' : 'text-neutral-400'} hover:text-green-600 active:bg-green-100`} title={c.is_shared ? 'Unshare' : 'Share'}><Share2 className="action-icon-svg" /></button>)}
                          <button onClick={() => deleteCustomer(c.id)} className="action-icon-btn text-neutral-400 hover:text-red-600 active:bg-red-100"><Trash2 className="action-icon-svg" /></button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Duplicates View */}
      {viewMode === 'duplicates' && (
        <div className="space-y-4">
          {duplicateGroups.length === 0 ? (
            <div className="bg-white rounded-2xl border border-neutral-100 p-12 text-center">
              <Check className="w-12 h-12 text-green-500 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-neutral-900 mb-2">No Duplicates Found</h3>
              <p className="text-neutral-500">Your customer database is clean!</p>
            </div>
          ) : (
            duplicateGroups.map((group, idx) => (
              <div key={idx} className="bg-white rounded-2xl border border-amber-200 overflow-hidden">
                <div className="px-4 py-3 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span className="font-medium text-amber-800">Potential Duplicates ({group.length} records)</span>
                  </div>
                  <button onClick={() => openMergeModal(group)} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700">
                    <GitMerge className="w-4 h-4" /> Merge
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
                  {group.map(c => (
                    <div key={c.id} className="p-4 bg-neutral-50 rounded-xl">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="font-semibold text-neutral-900">{c.first_name} {c.last_name}</p>
                          <TypeBadge type={c.customer_type || 'buyer'} />
                        </div>
                        <span className={`px-2 py-1 text-xs rounded-full capitalize ${statusColors[c.status]}`}>{c.status}</span>
                      </div>
                      <div className="space-y-1.5 text-sm">
                        {(c.emails || []).map((e, i) => (
                          <div key={i} className="flex items-center gap-2 text-neutral-600">
                            <Mail className="w-3.5 h-3.5 text-neutral-400" />
                            <span>{e.value}</span>
                            <span className="text-xs text-neutral-400">({e.label})</span>
                          </div>
                        ))}
                        {(c.phones || []).map((p, i) => (
                          <div key={i} className="flex items-center gap-2 text-neutral-600">
                            <Phone className="w-3.5 h-3.5 text-neutral-400" />
                            <span>{p.value}</span>
                            <span className="text-xs text-neutral-400">({p.label})</span>
                          </div>
                        ))}
                        {(c.addresses || []).map((a, i) => (
                          <div key={i} className="flex items-center gap-2 text-neutral-600">
                            <MapPin className="w-3.5 h-3.5 text-neutral-400" />
                            <span>{[a.street, a.city, a.state].filter(Boolean).join(', ')}</span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3 pt-3 border-t border-neutral-200 text-xs text-neutral-500">
                        Owner: {c.owner_name} • Created: {new Date(c.created_at).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Table View */}
      {viewMode === 'table' && (
        <div className="space-y-3">
          {/* Table Controls */}
          <div className="flex items-center gap-4 flex-wrap">
            {/* Width Presets */}
            <div className="hidden md:flex items-center bg-neutral-100 rounded-xl p-1">
              {[
                { value: 65, label: 'Compact' },
                { value: 80, label: 'Default' },
                { value: 90, label: 'Wide' },
                { value: 100, label: 'Full' },
              ].map(preset => (
                <button
                  key={preset.value}
                  onClick={() => setLayoutWidth(preset.value)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                    layoutWidth === preset.value
                      ? 'bg-white text-neutral-900 shadow-sm'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            {/* Column Settings */}
            <div className="relative">
              <button onClick={() => setShowColumnSettings(!showColumnSettings)} className="flex items-center gap-2 px-3 py-2 bg-white border border-neutral-200 rounded-xl hover:bg-neutral-50 text-sm text-neutral-700">
                <Columns className="w-4 h-4" /> Columns
              </button>
              {showColumnSettings && (
                <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-xl border border-neutral-200 shadow-lg z-20 p-2">
                  {[
                    { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone' },
                    { key: 'type', label: 'Type' }, { key: 'status', label: 'Status' }, { key: 'interest', label: 'Interest' },
                    { key: 'industry', label: 'Industry' }, { key: 'owner', label: 'Assigned To' }, { key: 'created', label: 'Created' }
                  ].map(col => (
                    <label key={col.key} className="flex items-center gap-2 px-2 py-1.5 hover:bg-neutral-50 rounded-lg cursor-pointer">
                      <input type="checkbox" checked={visibleColumns[col.key]} onChange={(e) => setVisibleColumns(prev => ({ ...prev, [col.key]: e.target.checked }))} className="w-4 h-4 rounded border-neutral-300 text-primary-500" />
                      <span className="text-sm text-neutral-700">{col.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Mobile Card View */}
          {isMobile ? (
            <div className="space-y-3">
              {filtered.map(c => (
                <div key={c.id} className={`bg-white rounded-2xl border p-4 ${selectedIds.has(c.id) ? 'border-primary-300 bg-primary-50' : 'border-neutral-100'}`}>
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      {isAdmin && <input type="checkbox" checked={selectedIds.has(c.id)} onChange={() => toggleSelect(c.id)} className="w-5 h-5 rounded border-neutral-300 text-primary-500" />}
                      <div>
                        <p className="font-semibold text-neutral-900">{c.first_name} {c.last_name}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <TypeBadge type={c.customer_type || 'buyer'} />
                          <span className={`px-2 py-0.5 text-xs rounded-full capitalize ${statusColors[c.status]}`}>{c.status}</span>
                        </div>
                      </div>
                    </div>
                    {c.is_shared && <Share2 className="w-4 h-4 text-green-500" />}
                  </div>
                  <div className="space-y-2 text-sm">
                    {getPrimaryEmail(c) && (
                      <a href={`mailto:${getPrimaryEmail(c)}`} className="flex items-center gap-2 text-blue-600">
                        <Mail className="w-4 h-4" /> {getPrimaryEmail(c)}
                      </a>
                    )}
                    {getPrimaryPhone(c) && (
                      <div className="flex items-center gap-3">
                        <a href={`tel:${getPrimaryPhone(c)}`} className="flex items-center gap-2 text-blue-600">
                          <Phone className="w-4 h-4" /> {getPrimaryPhone(c)}
                        </a>
                        <button onClick={() => openWhatsApp(getPrimaryPhone(c)!)} className="text-green-500">
                          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                        </button>
                      </div>
                    )}
                    {c.industry && <p className="text-neutral-500"><span className="font-medium">Industry:</span> {c.industry}</p>}
                    {c.owner_name && <p className="text-neutral-500"><span className="font-medium">Owner:</span> {c.owner_name}</p>}
                  </div>
                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-neutral-100">
                    <span className="text-xs text-neutral-400">{new Date(c.created_at).toLocaleDateString()}</span>
                    <div className="flex items-center gap-1">
                      <button onClick={() => { setSelectedCustomer(c); setShowNoteModal(true); }} className="p-2 text-neutral-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"><StickyNote className="w-5 h-5" /></button>
                      <button onClick={() => openEdit(c)} className="p-2 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 rounded-lg"><Edit2 className="w-5 h-5" /></button>
                      <button onClick={() => deleteCustomer(c.id)} className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-5 h-5" /></button>
                    </div>
                  </div>
                </div>
              ))}
              {filtered.length === 0 && <div className="text-center py-12 text-neutral-500">No customers found</div>}
            </div>
          ) : (
          /* Desktop Table */
          <div className="bg-white rounded-2xl border border-neutral-100 overflow-hidden transition-all">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-neutral-50 border-b border-neutral-100">
                <tr>
                  {isAdmin && (
                    <th className="px-4 py-3 text-left">
                      <input type="checkbox" checked={selectedIds.size === filtered.length && filtered.length > 0} onChange={toggleSelectAll} className="w-4 h-4 rounded border-neutral-300 text-primary-500" />
                    </th>
                  )}
                  {visibleColumns.name && <th className="px-4 py-3 text-left">
                    <button onClick={() => handleSort('first_name')} className="flex items-center gap-1 text-xs font-semibold text-neutral-600 uppercase tracking-wider hover:text-neutral-900">
                      Name <SortIcon field="first_name" />
                    </button>
                  </th>}
                  {visibleColumns.email && <th className="px-4 py-3 text-left">
                    <button onClick={() => handleSort('email')} className="flex items-center gap-1 text-xs font-semibold text-neutral-600 uppercase tracking-wider hover:text-neutral-900">
                      Email <SortIcon field="email" />
                    </button>
                  </th>}
                  {visibleColumns.phone && <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">Phone</th>}
                  {visibleColumns.type && <th className="px-4 py-3 text-left">
                    <button onClick={() => handleSort('customer_type')} className="flex items-center gap-1 text-xs font-semibold text-neutral-600 uppercase tracking-wider hover:text-neutral-900">
                      Type <SortIcon field="customer_type" />
                    </button>
                  </th>}
                  {visibleColumns.status && <th className="px-4 py-3 text-left">
                    <button onClick={() => handleSort('status')} className="flex items-center gap-1 text-xs font-semibold text-neutral-600 uppercase tracking-wider hover:text-neutral-900">
                      Status <SortIcon field="status" />
                    </button>
                  </th>}
                  {visibleColumns.interest && <th className="px-4 py-3 text-left">
                    <button onClick={() => handleSort('interest_level')} className="flex items-center gap-1 text-xs font-semibold text-neutral-600 uppercase tracking-wider hover:text-neutral-900">
                      Interest <SortIcon field="interest_level" />
                    </button>
                  </th>}
                  {visibleColumns.industry && <th className="px-4 py-3 text-left">
                    <button onClick={() => handleSort('industry')} className="flex items-center gap-1 text-xs font-semibold text-neutral-600 uppercase tracking-wider hover:text-neutral-900">
                      Industry <SortIcon field="industry" />
                    </button>
                  </th>}
                  {visibleColumns.owner && <th className="px-4 py-3 text-left">
                    <button onClick={() => handleSort('owner_name')} className="flex items-center gap-1 text-xs font-semibold text-neutral-600 uppercase tracking-wider hover:text-neutral-900">
                      Assigned To <SortIcon field="owner_name" />
                    </button>
                  </th>}
                  {visibleColumns.created && <th className="px-4 py-3 text-left">
                    <button onClick={() => handleSort('created_at')} className="flex items-center gap-1 text-xs font-semibold text-neutral-600 uppercase tracking-wider hover:text-neutral-900">
                      Created <SortIcon field="created_at" />
                    </button>
                  </th>}
                  <th className="px-4 py-3 text-right text-xs font-semibold text-neutral-600 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filtered.map(c => (
                  <tr key={c.id} className={`hover:bg-neutral-50 ${selectedIds.has(c.id) ? 'bg-primary-50' : ''}`}>
                    {isAdmin && (
                      <td className="px-4 py-3">
                        <input type="checkbox" checked={selectedIds.has(c.id)} onChange={() => toggleSelect(c.id)} className="w-4 h-4 rounded border-neutral-300 text-primary-500" />
                      </td>
                    )}
                    {visibleColumns.name && <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-neutral-900 whitespace-nowrap">{c.first_name} {c.last_name}</span>
                        {c.is_shared && <Share2 className="w-3 h-3 text-green-500" title="Shared" />}
                      </div>
                    </td>}
                    {visibleColumns.email && <td className="px-4 py-3 text-sm">
                      {getPrimaryEmail(c) ? (
                        <a href={`mailto:${getPrimaryEmail(c)}`} className="text-blue-600 hover:text-blue-800 hover:underline">{getPrimaryEmail(c)}</a>
                      ) : '-'}
                    </td>}
                    {visibleColumns.phone && <td className="px-4 py-3 text-sm">
                      {getPrimaryPhone(c) ? (
                        <div className="flex items-center gap-2">
                          <a href={`tel:${getPrimaryPhone(c)}`} className="text-blue-600 hover:text-blue-800 hover:underline">{getPrimaryPhone(c)}</a>
                          <button onClick={() => openWhatsApp(getPrimaryPhone(c)!)} className="text-green-500 hover:text-green-600" title="WhatsApp">
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                          </button>
                        </div>
                      ) : '-'}
                    </td>}
                    {visibleColumns.type && <td className="px-4 py-3">
                      <select 
                        value={c.customer_type || 'buyer'} 
                        onChange={async (e) => { await supabase.from('customers').update({ customer_type: e.target.value }).eq('id', c.id); loadData(); }}
                        className="px-2 py-1 text-xs rounded-lg border-0 bg-transparent cursor-pointer hover:bg-neutral-100 focus:ring-1 focus:ring-primary-500"
                      >
                        <option value="buyer">🛒 Buyer</option>
                        <option value="leader">👑 Leader</option>
                      </select>
                    </td>}
                    {visibleColumns.status && <td className="px-4 py-3">
                      <select 
                        value={c.status} 
                        onChange={async (e) => { await supabase.from('customers').update({ status: e.target.value }).eq('id', c.id); loadData(); }}
                        className={`px-2 py-1 text-xs rounded-lg border-0 cursor-pointer hover:opacity-80 focus:ring-1 focus:ring-primary-500 ${statusColors[c.status]}`}
                      >
                        <option value="lead">Lead</option>
                        <option value="contacted">Contacted</option>
                        <option value="interested">Interested</option>
                        <option value="customer">Customer</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </td>}
                    {visibleColumns.interest && <td className="px-4 py-3">
                      <select 
                        value={c.interest_level || ''} 
                        onChange={async (e) => { await supabase.from('customers').update({ interest_level: e.target.value || null }).eq('id', c.id); loadData(); }}
                        className="px-2 py-1 text-xs rounded-lg border-0 bg-transparent cursor-pointer hover:bg-neutral-100 focus:ring-1 focus:ring-primary-500"
                      >
                        <option value="">-</option>
                        {(dropdownOptions.interest_level || []).map(opt => <option key={opt.id} value={opt.label}>{opt.label}</option>)}
                      </select>
                    </td>}
                    {visibleColumns.industry && <td className="px-4 py-3">
                      <select 
                        value={c.industry || ''} 
                        onChange={async (e) => { await supabase.from('customers').update({ industry: e.target.value || null }).eq('id', c.id); loadData(); }}
                        className="px-2 py-1 text-xs rounded-lg border-0 bg-transparent cursor-pointer hover:bg-neutral-100 focus:ring-1 focus:ring-primary-500 text-neutral-600"
                      >
                        <option value="">-</option>
                        {(dropdownOptions.industry || []).map(opt => <option key={opt.id} value={opt.label}>{opt.label}</option>)}
                      </select>
                    </td>}
                    {visibleColumns.owner && <td className="px-4 py-3">
                      {isAdmin ? (
                        <select 
                          value={c.owner_id} 
                          onChange={async (e) => { await supabase.from('customers').update({ owner_id: e.target.value }).eq('id', c.id); loadData(); }}
                          className="px-2 py-1 text-xs rounded-lg border-0 bg-transparent cursor-pointer hover:bg-neutral-100 focus:ring-1 focus:ring-primary-500 text-neutral-600"
                        >
                          {activeUsers.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                        </select>
                      ) : (
                        <span className="text-neutral-600 text-sm">{c.owner_name}</span>
                      )}
                    </td>}
                    {visibleColumns.created && <td className="px-4 py-3 text-neutral-500 text-sm">{new Date(c.created_at).toLocaleDateString()}</td>}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2 md:gap-1">
                        <button onClick={() => openEdit(c)} className="p-3 md:p-1.5 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 active:bg-neutral-200 rounded-xl md:rounded transition-colors min-w-[48px] min-h-[48px] md:min-w-0 md:min-h-0 flex items-center justify-center"><Edit2 className="w-5 h-5 md:w-4 md:h-4" /></button>
                        <button onClick={() => deleteCustomer(c.id)} className="p-3 md:p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 active:bg-red-100 rounded-xl md:rounded transition-colors min-w-[48px] min-h-[48px] md:min-w-0 md:min-h-0 flex items-center justify-center"><Trash2 className="w-5 h-5 md:w-4 md:h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={isAdmin ? 11 : 10} className="px-4 py-12 text-center text-neutral-500">No customers found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
          )}
        </div>
      )}

      {/* Customer Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-neutral-100 sticky top-0 bg-white">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">{selectedCustomer ? 'Edit' : 'Add'} Customer</h2>
                {selectedCustomer && (
                  <div className="flex items-center gap-2 md:gap-1">
                    {getPrimaryPhone(selectedCustomer) && (
                      <>
                        <button onClick={() => openCall(getPrimaryPhone(selectedCustomer)!)} className="p-3 md:p-2 text-neutral-400 hover:text-blue-600 hover:bg-blue-50 active:bg-blue-100 rounded-xl md:rounded-lg transition-colors min-w-[48px] min-h-[48px] md:min-w-0 md:min-h-0 flex items-center justify-center" title="Call"><Phone className="w-6 h-6 md:w-5 md:h-5" /></button>
                        <button onClick={() => openWhatsApp(getPrimaryPhone(selectedCustomer)!)} className="p-3 md:p-2 text-neutral-400 hover:text-green-600 hover:bg-green-50 active:bg-green-100 rounded-xl md:rounded-lg transition-colors min-w-[48px] min-h-[48px] md:min-w-0 md:min-h-0 flex items-center justify-center" title="WhatsApp">
                          <svg className="w-6 h-6 md:w-5 md:h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                        </button>
                      </>
                    )}
                    {getPrimaryEmail(selectedCustomer) && (
                      <button onClick={() => openEmail(getPrimaryEmail(selectedCustomer)!)} className="p-3 md:p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 active:bg-red-100 rounded-xl md:rounded-lg transition-colors min-w-[48px] min-h-[48px] md:min-w-0 md:min-h-0 flex items-center justify-center" title="Email"><Mail className="w-6 h-6 md:w-5 md:h-5" /></button>
                    )}
                  </div>
                )}
              </div>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium mb-1">First Name *</label><input type="text" value={formData.first_name} onChange={(e) => setFormData(p => ({ ...p, first_name: e.target.value }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" required /></div>
                <div><label className="block text-sm font-medium mb-1">Last Name</label><input type="text" value={formData.last_name} onChange={(e) => setFormData(p => ({ ...p, last_name: e.target.value }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" /></div>
              </div>
              <div><label className="block text-sm font-medium mb-2">Email</label><MultiContactInput items={formData.emails} onChange={(emails) => setFormData(p => ({ ...p, emails }))} type="email" placeholder="email@example.com" /></div>
              <div><label className="block text-sm font-medium mb-2">Phone</label><MultiContactInput items={formData.phones} onChange={(phones) => setFormData(p => ({ ...p, phones }))} type="phone" placeholder="+1 234 567 8900" /></div>
              <div><label className="block text-sm font-medium mb-2">Address</label><MultiAddressInput items={formData.addresses} onChange={(addresses) => setFormData(p => ({ ...p, addresses }))} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Customer Type</label>
                  <select value={formData.customer_type} onChange={(e) => setFormData(p => ({ ...p, customer_type: e.target.value as CustomerType }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                    <option value="buyer">Buyer</option>
                    <option value="leader">Leader</option>
                  </select>
                </div>
                <div><label className="block text-sm font-medium mb-1">Status</label><select value={formData.status} onChange={(e) => setFormData(p => ({ ...p, status: e.target.value as Customer['status'] }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200"><option value="lead">Lead</option><option value="contacted">Contacted</option><option value="interested">Interested</option><option value="customer">Customer</option><option value="inactive">Inactive</option></select></div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Source</label>
                <select value={formData.source} onChange={(e) => setFormData(p => ({ ...p, source: e.target.value }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                  <option value="">Select source...</option>
                  {(dropdownOptions.source || []).map(opt => <option key={opt.id} value={opt.label}>{opt.label}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Interest Level</label>
                  <select value={formData.interest_level} onChange={(e) => setFormData(p => ({ ...p, interest_level: e.target.value }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                    <option value="">Select level...</option>
                    {(dropdownOptions.interest_level || []).map(opt => <option key={opt.id} value={opt.label}>{opt.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Preferred Contact</label>
                  <select value={formData.preferred_contact} onChange={(e) => setFormData(p => ({ ...p, preferred_contact: e.target.value }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                    <option value="">Select method...</option>
                    {(dropdownOptions.preferred_contact || []).map(opt => <option key={opt.id} value={opt.label}>{opt.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Industry</label>
                  <select value={formData.industry} onChange={(e) => setFormData(p => ({ ...p, industry: e.target.value }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                    <option value="">Select industry...</option>
                    {(dropdownOptions.industry || []).map(opt => <option key={opt.id} value={opt.label}>{opt.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Follow-up Frequency</label>
                  <select value={formData.follow_up_frequency} onChange={(e) => setFormData(p => ({ ...p, follow_up_frequency: e.target.value }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                    <option value="">Select frequency...</option>
                    {(dropdownOptions.follow_up_frequency || []).map(opt => <option key={opt.id} value={opt.label}>{opt.label}</option>)}
                  </select>
                </div>
              </div>
              {isAdmin && (
                <>
                  <div><label className="block text-sm font-medium mb-1">Assign To</label><select value={formData.owner_id} onChange={(e) => setFormData(p => ({ ...p, owner_id: e.target.value }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200"><option value="">Current Owner</option>{activeUsers.map(u => (<option key={u.id} value={u.id}>{u.name}</option>))}</select></div>
                  <div className="flex items-center gap-3 p-4 bg-neutral-50 rounded-xl">
                    <input type="checkbox" id="isShared" checked={formData.is_shared} onChange={(e) => setFormData(p => ({ ...p, is_shared: e.target.checked }))} className="w-5 h-5 rounded border-neutral-300 text-primary-500" />
                    <div><label htmlFor="isShared" className="text-sm font-medium text-neutral-900 flex items-center gap-2"><Share2 className="w-4 h-4" /> Shared Customer</label><p className="text-xs text-neutral-500 mt-0.5">Visible to all team members</p></div>
                  </div>
                </>
              )}
              <div className="flex justify-end gap-3 pt-4">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">{selectedCustomer ? 'Update' : 'Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Note Modal */}
      {showNoteModal && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-neutral-100"><h2 className="text-lg font-semibold">Add Note - {selectedCustomer.first_name}</h2></div>
            <div className="p-6 space-y-4">
              {selectedCustomer.notes && selectedCustomer.notes.length > 0 && (
                <div className="max-h-40 overflow-y-auto space-y-2">
                  {selectedCustomer.notes.map((n, i) => (<div key={i} className="p-3 bg-neutral-50 rounded-xl text-sm"><p className="text-neutral-900">{n.note}</p><p className="text-xs text-neutral-400 mt-1">{new Date(n.date).toLocaleString()}</p></div>))}
                </div>
              )}
              <textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Add a follow-up note..." className="w-full px-4 py-3 rounded-xl border border-neutral-200 h-24" />
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowNoteModal(false)} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={addNote} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">Add Note</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Assign Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-neutral-100"><h2 className="text-lg font-semibold">Assign {selectedIds.size} Customer(s)</h2></div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Assign to User</label>
                <select value={assignToUserId} onChange={(e) => setAssignToUserId(e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                  <option value="">Select user...</option>
                  {activeUsers.map(u => (<option key={u.id} value={u.id}>{u.name} ({u.role})</option>))}
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button onClick={() => { setShowAssignModal(false); setAssignToUserId(''); }} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={bulkAssign} disabled={!assignToUserId} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600 disabled:opacity-50">Assign</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Warning Modal */}
      {showDuplicateWarning && duplicateMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-neutral-100 flex items-center gap-3">
              <div className="p-2 bg-amber-100 rounded-xl"><AlertTriangle className="w-5 h-5 text-amber-600" /></div>
              <h2 className="text-lg font-semibold">Potential Duplicate Found</h2>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-neutral-600">This phone or email already exists for:</p>
              <div className="p-4 bg-neutral-50 rounded-xl">
                <p className="font-semibold text-neutral-900">{duplicateMatch.first_name} {duplicateMatch.last_name}</p>
                {getPrimaryEmail(duplicateMatch) && <p className="text-sm text-neutral-600 mt-1">{getPrimaryEmail(duplicateMatch)}</p>}
                {getPrimaryPhone(duplicateMatch) && <p className="text-sm text-neutral-600">{getPrimaryPhone(duplicateMatch)}</p>}
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button onClick={() => { setShowDuplicateWarning(false); setPendingFormData(null); setDuplicateMatch(null); }} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={proceedWithDuplicate} className="px-4 py-2 bg-amber-500 text-white rounded-xl hover:bg-amber-600">Add Anyway</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Merge Modal */}
      {showMergeModal && mergeCustomers && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">Merge Customers</h2>
              <p className="text-sm text-neutral-500 mt-1">Select the primary record to keep. Data from both will be combined.</p>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {mergeCustomers.map(c => (
                  <button key={c.id} onClick={() => setPrimaryMergeId(c.id)} className={`p-4 rounded-xl text-left transition-all ${primaryMergeId === c.id ? 'bg-primary-50 border-2 border-primary-500' : 'bg-neutral-50 border-2 border-transparent hover:border-neutral-300'}`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-neutral-900">{c.first_name} {c.last_name}</span>
                      {primaryMergeId === c.id && <span className="text-xs px-2 py-0.5 bg-primary-500 text-white rounded-full">Primary</span>}
                    </div>
                    <div className="space-y-1 text-sm text-neutral-600">
                      {getPrimaryEmail(c) && <p><Mail className="w-3 h-3 inline mr-1" />{getPrimaryEmail(c)}</p>}
                      {getPrimaryPhone(c) && <p><Phone className="w-3 h-3 inline mr-1" />{getPrimaryPhone(c)}</p>}
                      <p className="text-xs text-neutral-400">Status: {c.status} • Emails: {(c.emails || []).length} • Phones: {(c.phones || []).length}</p>
                    </div>
                  </button>
                ))}
              </div>
              <div className="p-4 bg-blue-50 rounded-xl text-sm text-blue-700">
                <strong>Merge will:</strong>
                <ul className="mt-2 space-y-1 list-disc list-inside">
                  <li>Keep primary's name, status, type, and other fields</li>
                  <li>Combine all emails from both records</li>
                  <li>Combine all phones from both records</li>
                  <li>Combine all addresses from both records</li>
                  <li>Append notes from secondary to primary</li>
                  <li>Delete the secondary record</li>
                </ul>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button onClick={() => { setShowMergeModal(false); setMergeCustomers(null); }} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={performMerge} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">Confirm Merge</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-6 border-b border-neutral-100 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Import Customers</h2>
              <button onClick={() => { setShowImportModal(false); setImportStep('upload'); setImportData([]); setImportMapping({}); }} className="p-1 text-neutral-400 hover:text-neutral-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {importStep === 'upload' && (
                <div className="text-center py-12">
                  <FileSpreadsheet className="w-16 h-16 text-neutral-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-neutral-900 mb-2">Upload Excel File</h3>
                  <p className="text-sm text-neutral-500 mb-6">Upload an .xlsx file with customer data</p>
                  <label className="inline-flex items-center gap-2 px-6 py-3 bg-primary-500 text-white rounded-xl hover:bg-primary-600 cursor-pointer">
                    <Upload className="w-4 h-4" /> Choose File
                    <input type="file" accept=".xlsx,.xls" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
              )}
              {importStep === 'mapping' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-sm text-neutral-600 mb-4"><Check className="w-4 h-4 text-green-500" /><span>Found {importData.length} rows. Map columns:</span></div>
                  <div className="grid gap-3">
                    {Object.keys(importData[0] || {}).map(col => (
                      <div key={col} className="flex items-center gap-4 p-3 bg-neutral-50 rounded-xl">
                        <span className="w-40 text-sm font-medium truncate">{col}</span>
                        <select value={importMapping[col] || ''} onChange={(e) => setImportMapping(p => ({ ...p, [col]: e.target.value }))} className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 text-sm">
                          <option value="">-- Skip --</option>
                          <option value="first_name">First Name</option><option value="last_name">Last Name</option><option value="email">Email</option><option value="phone">Phone</option>
                          <option value="customer_type">Customer Type</option><option value="status">Status</option><option value="tags">Tags</option><option value="street">Street</option><option value="city">City</option><option value="state">State</option><option value="zip">ZIP</option><option value="country">Country</option>
                        </select>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end gap-3 pt-4">
                    <button onClick={() => setImportStep('upload')} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Back</button>
                    <button onClick={() => setImportStep('preview')} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">Preview</button>
                  </div>
                </div>
              )}
              {importStep === 'preview' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-sm text-neutral-600 mb-4"><AlertCircle className="w-4 h-4 text-amber-500" /><span>Preview first 5 rows:</span></div>
                  <div className="overflow-x-auto border border-neutral-200 rounded-xl">
                    <table className="w-full text-sm">
                      <thead className="bg-neutral-50"><tr>{Object.entries(importMapping).filter(([, v]) => v).map(([col, field]) => (<th key={col} className="px-3 py-2 text-left text-xs font-medium uppercase">{field.replace('_', ' ')}</th>))}</tr></thead>
                      <tbody className="divide-y divide-neutral-100">{importData.slice(0, 5).map((row, i) => (<tr key={i}>{Object.entries(importMapping).filter(([, v]) => v).map(([col]) => (<td key={col} className="px-3 py-2 truncate max-w-[150px]">{row[col] || '-'}</td>))}</tr>))}</tbody>
                    </table>
                  </div>
                  <div className="flex justify-end gap-3 pt-4">
                    <button onClick={() => setImportStep('mapping')} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Back</button>
                    <button onClick={performImport} disabled={importing} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600 disabled:opacity-50">{importing ? 'Importing...' : `Import ${importData.length}`}</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Save Filter Modal */}
      {showSaveFilterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="p-6 border-b border-neutral-100"><h2 className="text-lg font-semibold">Save Current Filter</h2></div>
            <div className="p-6 space-y-4">
              <input type="text" value={newFilterName} onChange={(e) => setNewFilterName(e.target.value)} placeholder="Filter name..." className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" />
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowSaveFilterModal(false)} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={saveFilter} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">Save</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Email Templates Modal */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-6 border-b border-neutral-100 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Email Templates</h2>
              <button onClick={() => { setShowTemplateModal(false); setEditingTemplate(null); setTemplateForm({ name: '', subject: '', body: '', is_shared: false }); }} className="p-1 text-neutral-400 hover:text-neutral-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <div className="space-y-4 mb-6">
                <input type="text" value={templateForm.name} onChange={(e) => setTemplateForm(p => ({ ...p, name: e.target.value }))} placeholder="Template name" className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" />
                <input type="text" value={templateForm.subject} onChange={(e) => setTemplateForm(p => ({ ...p, subject: e.target.value }))} placeholder="Email subject" className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" />
                <textarea value={templateForm.body} onChange={(e) => setTemplateForm(p => ({ ...p, body: e.target.value }))} placeholder="Email body..." className="w-full px-4 py-3 rounded-xl border border-neutral-200 h-32" />
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={templateForm.is_shared} onChange={(e) => setTemplateForm(p => ({ ...p, is_shared: e.target.checked }))} className="w-4 h-4 rounded" />
                  <span className="text-sm text-neutral-600">Share with team</span>
                </label>
                <button onClick={saveTemplate} className="w-full px-4 py-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600">{editingTemplate ? 'Update' : 'Add'} Template</button>
              </div>
              <div className="border-t border-neutral-100 pt-4">
                <h3 className="text-sm font-medium text-neutral-700 mb-3">Your Templates</h3>
                {emailTemplates.length === 0 ? (
                  <p className="text-sm text-neutral-400 text-center py-4">No templates yet</p>
                ) : (
                  <div className="space-y-2">
                    {emailTemplates.map(t => (
                      <div key={t.id} className="flex items-center justify-between p-3 bg-neutral-50 rounded-xl">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm text-neutral-900">{t.name}</p>
                          <p className="text-xs text-neutral-500 truncate">{t.subject}</p>
                        </div>
                        <div className="flex items-center gap-1">
                          {t.is_shared && <Share2 className="w-3 h-3 text-green-500" />}
                          <button onClick={() => { setEditingTemplate(t); setTemplateForm({ name: t.name, subject: t.subject, body: t.body, is_shared: t.is_shared }); }} className="p-1.5 text-neutral-400 hover:text-neutral-600"><Edit2 className="w-4 h-4" /></button>
                          <button onClick={() => deleteTemplate(t.id)} className="p-1.5 text-neutral-400 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Template Picker Modal (for bulk email) */}
      {showTemplatePickerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">Send Email to {selectedIds.size} customer(s)</h2>
            </div>
            <div className="p-6 space-y-3">
              <button onClick={() => {
                const selected = customers.filter(c => selectedIds.has(c.id));
                const emails = selected.map(c => getPrimaryEmail(c)).filter(Boolean) as string[];
                console.log('Selected customers:', selected.length, 'Emails found:', emails);
                if (emails.length === 0) {
                  showToast('No emails found for selected customers');
                  return;
                }
                const textToCopy = emails.join(', ');
                // Create textarea and copy
                const ta = document.createElement('textarea');
                ta.value = textToCopy;
                ta.style.position = 'fixed';
                ta.style.left = '-9999px';
                ta.style.top = '0';
                document.body.appendChild(ta);
                ta.focus();
                ta.select();
                try {
                  const success = document.execCommand('copy');
                  if (success) {
                    showToast(`✓ Copied: ${textToCopy.substring(0, 50)}${textToCopy.length > 50 ? '...' : ''}`);
                  } else {
                    showToast('Copy command failed');
                  }
                } catch (err) {
                  showToast('Copy failed - please select and copy manually');
                }
                document.body.removeChild(ta);
                setShowTemplatePickerModal(false);
              }} className="w-full p-3 text-left bg-green-50 rounded-xl hover:bg-green-100 flex items-center gap-3">
                <Copy className="w-5 h-5 text-green-600" />
                <div>
                  <p className="font-medium text-neutral-900">Copy Emails to Clipboard</p>
                  <p className="text-xs text-neutral-500">Paste into any email app</p>
                </div>
              </button>
              <button onClick={() => {
                const emails = customers.filter(c => selectedIds.has(c.id)).map(c => getPrimaryEmail(c)).filter(Boolean) as string[];
                if (emails.length > 0) {
                  const link = document.createElement('a');
                  link.href = `mailto:?bcc=${emails.join(',')}`;
                  link.click();
                }
                setShowTemplatePickerModal(false);
              }} className="w-full p-3 text-left bg-neutral-50 rounded-xl hover:bg-neutral-100">
                <p className="font-medium text-neutral-900">Blank Email</p>
                <p className="text-xs text-neutral-500">Open default email client</p>
              </button>
              {emailTemplates.map(t => (
                <button key={t.id} onClick={() => {
                  const emails = customers.filter(c => selectedIds.has(c.id)).map(c => getPrimaryEmail(c)).filter(Boolean) as string[];
                  useTemplate(t, emails);
                }} className="w-full p-3 text-left bg-neutral-50 rounded-xl hover:bg-neutral-100">
                  <p className="font-medium text-neutral-900">{t.name}</p>
                  <p className="text-xs text-neutral-500 truncate">{t.subject}</p>
                </button>
              ))}
              <button onClick={() => setShowTemplatePickerModal(false)} className="w-full px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Reminder Modal */}
      {showReminderModal && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-neutral-100"><h2 className="text-lg font-semibold">Add Reminder - {selectedCustomer.first_name}</h2></div>
            <div className="p-6 space-y-4">
              <input type="text" value={reminderForm.title} onChange={(e) => setReminderForm(p => ({ ...p, title: e.target.value }))} placeholder="Reminder title" className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" />
              <textarea value={reminderForm.description} onChange={(e) => setReminderForm(p => ({ ...p, description: e.target.value }))} placeholder="Description (optional)" className="w-full px-4 py-3 rounded-xl border border-neutral-200 h-20" />
              <input type="datetime-local" value={reminderForm.remind_at} onChange={(e) => setReminderForm(p => ({ ...p, remind_at: e.target.value }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" />
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowReminderModal(false)} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={saveReminder} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">Add Reminder</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-3 bg-neutral-900 text-white rounded-xl shadow-lg flex items-center gap-2 animate-pulse">
          <Check className="w-4 h-4 text-green-400" />
          {toast}
        </div>
      )}
    </div>
  );
}
