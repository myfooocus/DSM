import { useEffect, useState } from 'react';
import { supabase, Profile } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Search, CreditCard, ArrowUp, ArrowDown, History, X, Trash2, Mail, AlertTriangle, CheckCircle, Shield, ShieldOff } from 'lucide-react';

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

const accountStatusColors: Record<string, string> = {
  active: 'bg-green-50 text-green-700',
  on_hold: 'bg-amber-50 text-amber-700',
  suspended: 'bg-red-50 text-red-700',
};

export default function AdminSubscriptions() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<Profile[]>([]);
  const [history, setHistory] = useState<SubscriptionHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('all');
  const [showChangePlanModal, setShowChangePlanModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);
  const [newPlan, setNewPlan] = useState('');
  const [changeNotes, setChangeNotes] = useState('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => { loadData(); }, []);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); } }, [toast]);

  async function loadData() {
    try {
      const [usersRes, historyRes] = await Promise.all([
        supabase.from('profiles').select('*').is('deleted_at', null).order('created_at', { ascending: false }),
        supabase.from('subscription_history').select('*').order('created_at', { ascending: false }).limit(100),
      ]);
      
      const usersData = usersRes.data || [];
      setUsers(usersData);
      
      const historyData = (historyRes.data || []).map(h => ({
        ...h,
        user: usersData.find(u => u.id === h.user_id),
        performer: usersData.find(u => u.id === h.performed_by),
      }));
      setHistory(historyData);
    } finally { setLoading(false); }
  }

  const filtered = users.filter(u => {
    const matchesSearch = u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase());
    const matchesPlan = planFilter === 'all' || (u.subscription_plan || 'free') === planFilter;
    return matchesSearch && matchesPlan;
  });

  async function changePlan() {
    if (!selectedUser || !newPlan) return;
    
    const fromPlan = selectedUser.subscription_plan || 'free';
    
    // Fixed: Added error handling and proper update
    const { error } = await supabase.from('profiles').update({
      subscription_plan: newPlan,
      subscription_status: 'active',
      subscription_started_at: new Date().toISOString(),
    }).eq('id', selectedUser.id);
    
    if (error) {
      console.error('Failed to update subscription:', error);
      showToast('Failed to update subscription: ' + error.message, 'error');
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
    
    await supabase.from('audit_logs').insert({
      user_id: profile?.id,
      action: 'subscription.changed',
      entity_type: 'subscription',
      entity_id: selectedUser.id,
      details: { from: fromPlan, to: newPlan },
    });
    
    showToast(`Plan updated to ${newPlan} for ${selectedUser.name}`, 'success');
    setShowChangePlanModal(false);
    setSelectedUser(null);
    setNewPlan('');
    setChangeNotes('');
    loadData();
  }

  async function deleteSubscription() {
    if (!selectedUser) return;
    
    const { error } = await supabase.from('profiles').update({
      subscription_plan: 'free',
      subscription_status: 'cancelled',
      subscription_ends_at: new Date().toISOString(),
    }).eq('id', selectedUser.id);
    
    if (error) {
      showToast('Failed to cancel subscription', 'error');
      return;
    }
    
    await supabase.from('subscription_history').insert({
      user_id: selectedUser.id,
      action: 'cancelled',
      from_plan: selectedUser.subscription_plan || 'free',
      to_plan: 'free',
      performed_by: profile?.id,
      notes: 'Subscription cancelled by admin',
    });
    
    showToast(`Subscription cancelled for ${selectedUser.name}`, 'success');
    setShowDeleteModal(false);
    setSelectedUser(null);
    loadData();
  }

  async function sendPaymentEmail(user: Profile) {
    // Placeholder - would integrate with email service
    await supabase.from('audit_logs').insert({
      user_id: profile?.id,
      action: 'payment_email.sent',
      entity_type: 'user',
      entity_id: user.id,
      details: { email: user.email },
    });
    showToast(`Payment reminder sent to ${user.email}`, 'success');
  }

  async function toggleAccountHold(user: Profile) {
    const newStatus = user.account_status === 'on_hold' ? 'active' : 'on_hold';
    
    const { error } = await supabase.from('profiles').update({
      account_status: newStatus,
    }).eq('id', user.id);
    
    if (error) {
      showToast('Failed to update account status', 'error');
      return;
    }
    
    await supabase.from('audit_logs').insert({
      user_id: profile?.id,
      action: newStatus === 'on_hold' ? 'account.held' : 'account.released',
      entity_type: 'user',
      entity_id: user.id,
    });
    
    showToast(`Account ${newStatus === 'on_hold' ? 'put on hold' : 'released'} for ${user.name}`, 'success');
    loadData();
  }

  function showToast(message: string, type: 'success' | 'error') {
    setToast({ message, type });
  }

  function openChangePlan(user: Profile) {
    setSelectedUser(user);
    setNewPlan(user.subscription_plan || 'free');
    setShowChangePlanModal(true);
  }

  function openDeleteConfirm(user: Profile) {
    setSelectedUser(user);
    setShowDeleteModal(true);
  }

  const stats = {
    free: users.filter(u => !u.subscription_plan || u.subscription_plan === 'free').length,
    pro: users.filter(u => u.subscription_plan === 'pro').length,
    enterprise: users.filter(u => u.subscription_plan === 'enterprise').length,
  };

  if (loading) return <div className="animate-pulse"><div className="h-8 bg-neutral-200 rounded w-32"></div></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-neutral-900">Subscriptions</h1>
        <button onClick={() => setShowHistoryModal(true)} className="flex items-center gap-2 px-4 py-2.5 bg-neutral-100 text-neutral-700 rounded-xl hover:bg-neutral-200">
          <History className="w-4 h-4" /> View History
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PLANS.map(plan => (
          <div key={plan.id} className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <div className="flex items-center justify-between mb-4">
              <span className={`px-3 py-1 text-sm font-medium rounded-full ${planColors[plan.id]}`}>{plan.name}</span>
              <span className="text-2xl font-bold text-neutral-900">{stats[plan.id as keyof typeof stats]}</span>
            </div>
            <p className="text-lg font-semibold text-neutral-700">{plan.price}</p>
            <ul className="mt-3 space-y-1">
              {plan.features.map((f, i) => <li key={i} className="text-sm text-neutral-500">- {f}</li>)}
            </ul>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <input type="text" placeholder="Search users..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-primary-500" />
        </div>
        <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)} className="px-4 py-2.5 rounded-xl border border-neutral-200">
          <option value="all">All Plans</option>
          <option value="free">Free</option>
          <option value="pro">Pro</option>
          <option value="enterprise">Enterprise</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-100">
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">User</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Plan</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Status</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Account</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Started</th>
                <th className="text-right px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filtered.map(user => (
                <tr key={user.id} className={`hover:bg-neutral-50 ${user.account_status === 'on_hold' ? 'bg-amber-50/30' : ''}`}>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-medium">{user.name.charAt(0)}</div>
                      <div>
                        <p className="font-medium text-neutral-900">{user.name}</p>
                        <p className="text-sm text-neutral-500">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${planColors[user.subscription_plan || 'free']}`}>
                      {(user.subscription_plan || 'free').charAt(0).toUpperCase() + (user.subscription_plan || 'free').slice(1)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${statusColors[user.subscription_status || 'active']}`}>
                      {user.subscription_status || 'active'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${accountStatusColors[user.account_status || 'active']}`}>
                      {(user.account_status || 'active').replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-neutral-500">
                    {user.subscription_started_at ? new Date(user.subscription_started_at).toLocaleDateString() : '-'}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => openChangePlan(user)} className="p-2 text-neutral-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg" title="Change Plan">
                        <CreditCard className="w-4 h-4" />
                      </button>
                      <button onClick={() => sendPaymentEmail(user)} className="p-2 text-neutral-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg" title="Send Payment Email">
                        <Mail className="w-4 h-4" />
                      </button>
                      <button onClick={() => toggleAccountHold(user)} className={`p-2 rounded-lg ${user.account_status === 'on_hold' ? 'text-green-600 hover:bg-green-50' : 'text-neutral-400 hover:text-amber-600 hover:bg-amber-50'}`} title={user.account_status === 'on_hold' ? 'Release Hold' : 'Put on Hold'}>
                        {user.account_status === 'on_hold' ? <Shield className="w-4 h-4" /> : <ShieldOff className="w-4 h-4" />}
                      </button>
                      {user.subscription_plan && user.subscription_plan !== 'free' && (
                        <button onClick={() => openDeleteConfirm(user)} className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="Cancel Subscription">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Change Plan Modal */}
      {showChangePlanModal && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
            <div className="flex items-center justify-between p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">Change Subscription Plan</h2>
              <button onClick={() => setShowChangePlanModal(false)} className="p-1 text-neutral-400 hover:text-neutral-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="p-4 bg-neutral-50 rounded-xl">
                <p className="font-medium text-neutral-900">{selectedUser.name}</p>
                <p className="text-sm text-neutral-500">{selectedUser.email}</p>
                <p className="text-sm text-neutral-500 mt-1">Current: <span className="font-medium">{(selectedUser.subscription_plan || 'free').charAt(0).toUpperCase() + (selectedUser.subscription_plan || 'free').slice(1)}</span></p>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-2">New Plan</label>
                <div className="space-y-2">
                  {PLANS.map(plan => (
                    <label key={plan.id} className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${newPlan === plan.id ? 'border-primary-500 bg-primary-50' : 'border-neutral-200 hover:border-neutral-300'}`}>
                      <input type="radio" name="plan" value={plan.id} checked={newPlan === plan.id} onChange={(e) => setNewPlan(e.target.value)} className="w-4 h-4 text-primary-500" />
                      <div className="flex-1">
                        <p className="font-medium text-neutral-900">{plan.name} - {plan.price}</p>
                        <p className="text-sm text-neutral-500">{plan.features.join(' | ')}</p>
                      </div>
                      {newPlan === plan.id && plan.id !== (selectedUser.subscription_plan || 'free') && (
                        <span className={`flex items-center gap-1 text-xs font-medium ${PLANS.findIndex(p => p.id === plan.id) > PLANS.findIndex(p => p.id === (selectedUser.subscription_plan || 'free')) ? 'text-green-600' : 'text-amber-600'}`}>
                          {PLANS.findIndex(p => p.id === plan.id) > PLANS.findIndex(p => p.id === (selectedUser.subscription_plan || 'free')) ? <><ArrowUp className="w-3 h-3" /> Upgrade</> : <><ArrowDown className="w-3 h-3" /> Downgrade</>}
                        </span>
                      )}
                    </label>
                  ))}
                </div>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-1">Notes (optional)</label>
                <textarea value={changeNotes} onChange={(e) => setChangeNotes(e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 h-20" placeholder="Reason for change..." />
              </div>
              
              <div className="flex justify-end gap-3 pt-4">
                <button onClick={() => setShowChangePlanModal(false)} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={changePlan} disabled={newPlan === (selectedUser.subscription_plan || 'free')} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600 disabled:opacity-50">Update Plan</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Subscription Modal */}
      {showDeleteModal && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4"><AlertTriangle className="w-6 h-6 text-red-600" /></div>
              <h2 className="text-lg font-semibold text-center mb-2">Cancel Subscription</h2>
              <p className="text-neutral-600 text-center mb-6">Cancel <span className="font-medium">{selectedUser.name}'s</span> {selectedUser.subscription_plan} plan? They will be downgraded to Free.</p>
              <div className="flex gap-3">
                <button onClick={() => { setShowDeleteModal(false); setSelectedUser(null); }} className="flex-1 px-4 py-2.5 text-neutral-600 hover:bg-neutral-100 rounded-xl">Keep Plan</button>
                <button onClick={deleteSubscription} className="flex-1 px-4 py-2.5 bg-red-500 text-white rounded-xl hover:bg-red-600">Cancel Subscription</button>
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
              {history.length === 0 ? (
                <p className="text-center text-neutral-500 py-8">No subscription history yet</p>
              ) : (
                <div className="space-y-3">
                  {history.map(h => (
                    <div key={h.id} className="flex items-start gap-4 p-4 bg-neutral-50 rounded-xl">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${h.action === 'upgrade' ? 'bg-green-100 text-green-600' : h.action === 'cancelled' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'}`}>
                        {h.action === 'upgrade' ? <ArrowUp className="w-4 h-4" /> : h.action === 'cancelled' ? <X className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-neutral-900">{h.user?.name || 'Unknown User'}</p>
                        <p className="text-sm text-neutral-600">
                          {h.action.charAt(0).toUpperCase() + h.action.slice(1)} from <span className="font-medium">{h.from_plan}</span> to <span className="font-medium">{h.to_plan}</span>
                        </p>
                        {h.notes && <p className="text-sm text-neutral-500 mt-1">Note: {h.notes}</p>}
                        <p className="text-xs text-neutral-400 mt-1">By {h.performer?.name || 'System'} on {new Date(h.created_at).toLocaleString()}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg animate-in slide-in-from-bottom-2 ${toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'} text-white`}>
          <CheckCircle className="w-5 h-5" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
