import { useEffect, useState, useMemo } from 'react';
import { supabase, Profile } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Search, Edit2, Trash2, Shield, UserCheck, User, Upload, RotateCcw, AlertTriangle, Users, UserX, CheckCircle, UserPlus, ShieldOff } from 'lucide-react';

export default function AdminUsers() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'active' | 'deleted'>('active');
  const [showModal, setShowModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showPermanentDeleteModal, setShowPermanentDeleteModal] = useState(false);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [showBulkAssignModal, setShowBulkAssignModal] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [userToDelete, setUserToDelete] = useState<Profile | null>(null);
  const [permanentDeleteConfirm, setPermanentDeleteConfirm] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
  const [bulkAssignTarget, setBulkAssignTarget] = useState('');
  const [bulkActionLoading, setBulkActionLoading] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [formData, setFormData] = useState({ email: '', name: '', role: 'member' as Profile['role'], status: 'active' as Profile['status'], upline_id: '', can_import_export: false });

  useEffect(() => { loadUsers(); }, []);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); } }, [toast]);

  async function loadUsers() {
    setLoading(true);
    try {
      const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      setUsers(data || []);
    } catch (err) {
      console.error('Failed to load users:', err);
    } finally { 
      setLoading(false); 
    }
  }

  const activeUsers = useMemo(() => users.filter(u => !u.deleted_at), [users]);
  const deletedUsers = useMemo(() => users.filter(u => u.deleted_at), [users]);

  const filtered = useMemo(() => {
    return (viewMode === 'active' ? activeUsers : deletedUsers).filter(u => {
      const matchesSearch = u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase());
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [viewMode, activeUsers, deletedUsers, search, roleFilter]);

  // Selectable users (exclude current user and admins for deletion)
  const selectableUsers = useMemo(() => filtered.filter(u => u.id !== profile?.id), [filtered, profile?.id]);
  const allSelectableSelected = selectableUsers.length > 0 && selectableUsers.every(u => selectedUsers.has(u.id));

  function toggleSelectAll() {
    if (allSelectableSelected) {
      setSelectedUsers(new Set());
    } else {
      setSelectedUsers(new Set(selectableUsers.map(u => u.id)));
    }
  }

  function toggleSelectUser(userId: string) {
    const newSet = new Set(selectedUsers);
    if (newSet.has(userId)) newSet.delete(userId);
    else newSet.add(userId);
    setSelectedUsers(newSet);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (editingUser) {
      const { error } = await supabase.from('profiles').update({ name: formData.name, role: formData.role, status: formData.status, upline_id: formData.upline_id || null, can_import_export: formData.can_import_export }).eq('id', editingUser.id);
      if (error) {
        console.error('Failed to update user:', error);
        showToast(`Failed to update user: ${error.message}`, 'error');
        return;
      }
      await logAction('user.updated', 'user', editingUser.id);
      showToast('User updated successfully', 'success');
      setShowModal(false);
      resetForm();
      await loadUsers();
    }
  }

  async function softDeleteUser() {
    if (!userToDelete) return;
    const deletedAt = new Date().toISOString();
    const { error } = await supabase.from('profiles').update({ status: 'inactive', deleted_at: deletedAt }).eq('id', userToDelete.id);
    if (error) {
      console.error('Failed to delete user:', error);
      showToast(`Failed to delete user: ${error.message}`, 'error');
    } else {
      setUsers(prev => prev.map(u => u.id === userToDelete.id ? { ...u, status: 'inactive' as const, deleted_at: deletedAt } : u));
      await logAction('user.deleted', 'user', userToDelete.id);
      showToast(`${userToDelete.name} has been deleted`, 'success');
    }
    setShowDeleteModal(false);
    setUserToDelete(null);
  }

  async function bulkSoftDelete() {
    if (selectedUsers.size === 0) return;
    setBulkActionLoading(true);
    const deletedAt = new Date().toISOString();
    const ids = Array.from(selectedUsers);
    
    const { error } = await supabase.from('profiles').update({ status: 'inactive', deleted_at: deletedAt }).in('id', ids);
    if (!error) {
      setUsers(prev => prev.map(u => ids.includes(u.id) ? { ...u, status: 'inactive' as const, deleted_at: deletedAt } : u));
      for (const id of ids) await logAction('user.deleted', 'user', id);
      showToast(`${ids.length} users deleted`, 'success');
      setSelectedUsers(new Set());
    } else {
      showToast('Failed to delete users', 'error');
    }
    setBulkActionLoading(false);
    setShowBulkDeleteModal(false);
  }

  async function bulkAssignCustomers() {
    if (selectedUsers.size === 0 || !bulkAssignTarget) return;
    setBulkActionLoading(true);
    const sourceIds = Array.from(selectedUsers);
    
    const { error, count } = await supabase.from('customers').update({ assigned_to: bulkAssignTarget }).in('assigned_to', sourceIds);
    if (!error) {
      for (const id of sourceIds) await logAction('customers.bulk_reassigned', 'user', id);
      showToast(`Customers reassigned successfully`, 'success');
      setSelectedUsers(new Set());
    } else {
      showToast('Failed to reassign customers', 'error');
    }
    setBulkActionLoading(false);
    setShowBulkAssignModal(false);
    setBulkAssignTarget('');
  }

  async function restoreUser(user: Profile) {
    const { error } = await supabase.from('profiles').update({ status: 'active', deleted_at: null }).eq('id', user.id);
    if (error) {
      console.error('Failed to restore user:', error);
      showToast(`Failed to restore user: ${error.message}`, 'error');
    } else {
      setUsers(prev => prev.map(u => u.id === user.id ? { ...u, status: 'active' as const, deleted_at: undefined } : u));
      await logAction('user.restored', 'user', user.id);
      showToast(`${user.name} has been restored`, 'success');
    }
  }

  async function permanentDeleteUser() {
    if (!userToDelete || permanentDeleteConfirm !== userToDelete.email) return;
    const { error } = await supabase.from('profiles').delete().eq('id', userToDelete.id);
    if (error) {
      console.error('Failed to permanently delete user:', error);
      showToast(`Failed to delete user: ${error.message}`, 'error');
    } else {
      setUsers(prev => prev.filter(u => u.id !== userToDelete.id));
      await logAction('user.permanently_deleted', 'user', userToDelete.id);
      showToast(`${userToDelete.name} permanently deleted`, 'success');
    }
    setShowPermanentDeleteModal(false);
    setUserToDelete(null);
    setPermanentDeleteConfirm('');
  }

  async function logAction(action: string, entityType: string, entityId: string) {
    await supabase.from('audit_logs').insert({ user_id: profile?.id, action, entity_type: entityType, entity_id: entityId });
  }

  function showToast(message: string, type: 'success' | 'error') {
    setToast({ message, type });
  }

  function resetForm() {
    setFormData({ email: '', name: '', role: 'member', status: 'active', upline_id: '', can_import_export: false });
    setEditingUser(null);
  }

  function openEdit(user: Profile) {
    setEditingUser(user);
    setFormData({ email: user.email, name: user.name, role: user.role, status: user.status, upline_id: user.upline_id || '', can_import_export: user.can_import_export || false });
    setShowModal(true);
  }

  const roleIcons = { admin: Shield, leader: UserCheck, member: User };
  const roleColors = { admin: 'bg-purple-50 text-purple-700', leader: 'bg-blue-50 text-blue-700', member: 'bg-neutral-100 text-neutral-600' };
  const statusColors: Record<string, string> = { active: 'bg-green-50 text-green-700', inactive: 'bg-red-50 text-red-700', pending: 'bg-amber-50 text-amber-700' };
  const accountStatusColors: Record<string, string> = { active: 'bg-green-50 text-green-700', on_hold: 'bg-amber-50 text-amber-700', suspended: 'bg-red-50 text-red-700' };

  async function toggleAccountHold(user: Profile) {
    const newStatus = user.account_status === 'on_hold' ? 'active' : 'on_hold';
    const { error } = await supabase.from('profiles').update({ account_status: newStatus }).eq('id', user.id);
    if (error) {
      console.error('Failed to toggle account hold:', error);
      showToast(`Failed to update account status: ${error.message}`, 'error');
    } else {
      setUsers(prev => prev.map(u => u.id === user.id ? { ...u, account_status: newStatus as any } : u));
      await logAction(newStatus === 'on_hold' ? 'account.held' : 'account.released', 'user', user.id);
      showToast(`Account ${newStatus === 'on_hold' ? 'put on hold' : 'released'}`, 'success');
    }
  }

  if (loading) return <div className="animate-pulse"><div className="h-8 bg-neutral-200 rounded w-32"></div></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-neutral-900">User Management</h1>
        <div className="flex items-center gap-2 bg-neutral-100 rounded-xl p-1">
          <button onClick={() => { setViewMode('active'); setSelectedUsers(new Set()); }} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${viewMode === 'active' ? 'bg-white shadow-sm text-neutral-900' : 'text-neutral-600 hover:text-neutral-900'}`}>
            <Users className="w-4 h-4" /> Active ({activeUsers.length})
          </button>
          <button onClick={() => { setViewMode('deleted'); setSelectedUsers(new Set()); }} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${viewMode === 'deleted' ? 'bg-white shadow-sm text-neutral-900' : 'text-neutral-600 hover:text-neutral-900'}`}>
            <UserX className="w-4 h-4" /> Deleted ({deletedUsers.length})
          </button>
        </div>
      </div>

      {/* Filters & Bulk Actions */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <input type="text" placeholder="Search users..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent" />
        </div>
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="px-4 py-2.5 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-primary-500">
          <option value="all">All Roles</option>
          <option value="admin">Admin</option>
          <option value="leader">Leader</option>
          <option value="member">Member</option>
        </select>
        {selectedUsers.size > 0 && viewMode === 'active' && (
          <div className="flex gap-2">
            <button onClick={() => setShowBulkAssignModal(true)} className="flex items-center gap-2 px-4 py-2.5 bg-blue-500 text-white rounded-xl hover:bg-blue-600 transition-colors">
              <UserPlus className="w-4 h-4" /> Assign Customers ({selectedUsers.size})
            </button>
            <button onClick={() => setShowBulkDeleteModal(true)} className="flex items-center gap-2 px-4 py-2.5 bg-red-500 text-white rounded-xl hover:bg-red-600 transition-colors">
              <Trash2 className="w-4 h-4" /> Delete Selected ({selectedUsers.size})
            </button>
          </div>
        )}
      </div>

      {/* User Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-100">
                {viewMode === 'active' && (
                  <th className="w-12 px-4 py-4">
                    <input type="checkbox" checked={allSelectableSelected} onChange={toggleSelectAll} className="w-4 h-4 rounded border-neutral-300 text-primary-500 focus:ring-primary-500" />
                  </th>
                )}
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">User</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Role</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Status</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Account</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Import/Export</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Upline</th>
                <th className="text-left px-6 py-4 text-xs font-medium text-neutral-500 uppercase">{viewMode === 'deleted' ? 'Deleted' : 'Joined'}</th>
                <th className="text-right px-6 py-4 text-xs font-medium text-neutral-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={viewMode === 'active' ? 9 : 8} className="px-6 py-12 text-center text-neutral-500">{viewMode === 'deleted' ? 'No deleted users' : 'No users found'}</td></tr>
              ) : filtered.map(user => {
                const RoleIcon = roleIcons[user.role];
                const upline = users.find(u => u.id === user.upline_id);
                const isSelectable = user.id !== profile?.id;
                return (
                  <tr key={user.id} className={`hover:bg-neutral-50 ${viewMode === 'deleted' ? 'opacity-75' : ''} ${selectedUsers.has(user.id) ? 'bg-primary-50/50' : ''}`}>
                    {viewMode === 'active' && (
                      <td className="w-12 px-4 py-4">
                        {isSelectable ? (
                          <input type="checkbox" checked={selectedUsers.has(user.id)} onChange={() => toggleSelectUser(user.id)} className="w-4 h-4 rounded border-neutral-300 text-primary-500 focus:ring-primary-500" />
                        ) : <span className="w-4 h-4 block" />}
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center font-medium ${viewMode === 'deleted' ? 'bg-neutral-200 text-neutral-500' : 'bg-primary-100 text-primary-600'}`}>{user.name.charAt(0)}</div>
                        <div>
                          <p className="font-medium text-neutral-900">{user.name}</p>
                          <p className="text-sm text-neutral-500">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full ${roleColors[user.role]}`}>
                        <RoleIcon className="w-3.5 h-3.5" /> {user.role}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${statusColors[user.status] || 'bg-neutral-100 text-neutral-600'}`}>{user.status}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${accountStatusColors[user.account_status || 'active']}`}>{(user.account_status || 'active').replace('_', ' ')}</span>
                    </td>
                    <td className="px-6 py-4">
                      {user.role === 'admin' ? (
                        <span className="text-xs text-neutral-400">Always</span>
                      ) : user.can_import_export ? (
                        <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-green-50 text-green-700">Allowed</span>
                      ) : (
                        <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-neutral-100 text-neutral-500">No</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-neutral-500">{upline?.name || '-'}</td>
                    <td className="px-6 py-4 text-sm text-neutral-500">
                      {viewMode === 'deleted' && user.deleted_at ? new Date(user.deleted_at).toLocaleDateString() : new Date(user.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        {viewMode === 'active' ? (
                          <>
                            <button onClick={() => openEdit(user)} className="p-1.5 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 rounded-lg" title="Edit"><Edit2 className="w-4 h-4" /></button>
                            {user.id !== profile?.id && (
                              <>
                                <button onClick={() => toggleAccountHold(user)} className={`p-1.5 rounded-lg ${user.account_status === 'on_hold' ? 'text-green-600 hover:bg-green-50' : 'text-neutral-400 hover:text-amber-600 hover:bg-amber-50'}`} title={user.account_status === 'on_hold' ? 'Release Hold' : 'Put on Hold'}>
                                  {user.account_status === 'on_hold' ? <Shield className="w-4 h-4" /> : <ShieldOff className="w-4 h-4" />}
                                </button>
                                <button onClick={() => { setUserToDelete(user); setShowDeleteModal(true); }} className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="Delete"><Trash2 className="w-4 h-4" /></button>
                              </>
                            )}
                          </>
                        ) : (
                          <>
                            <button onClick={() => restoreUser(user)} className="p-1.5 text-neutral-400 hover:text-green-600 hover:bg-green-50 rounded-lg" title="Restore"><RotateCcw className="w-4 h-4" /></button>
                            <button onClick={() => { setUserToDelete(user); setPermanentDeleteConfirm(''); setShowPermanentDeleteModal(true); }} className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="Permanently Delete"><Trash2 className="w-4 h-4" /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Modal */}
      {showModal && editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
            <div className="p-6 border-b border-neutral-100"><h2 className="text-lg font-semibold">Edit User</h2></div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div><label className="block text-sm font-medium mb-1">Email</label><input type="email" value={formData.email} disabled className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50" /></div>
              <div><label className="block text-sm font-medium mb-1">Name</label><input type="text" value={formData.name} onChange={(e) => setFormData(p => ({ ...p, name: e.target.value }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" required /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium mb-1">Role</label><select value={formData.role} onChange={(e) => setFormData(p => ({ ...p, role: e.target.value as Profile['role'] }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200"><option value="admin">Admin</option><option value="leader">Leader</option><option value="member">Member</option></select></div>
                <div><label className="block text-sm font-medium mb-1">Status</label><select value={formData.status} onChange={(e) => setFormData(p => ({ ...p, status: e.target.value as Profile['status'] }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200"><option value="active">Active</option><option value="inactive">Inactive</option><option value="pending">Pending</option></select></div>
              </div>
              <div><label className="block text-sm font-medium mb-1">Upline</label><select value={formData.upline_id} onChange={(e) => setFormData(p => ({ ...p, upline_id: e.target.value }))} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200"><option value="">None</option>{activeUsers.filter(u => u.id !== editingUser.id).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
              {formData.role !== 'admin' && (
                <div className="flex items-center gap-3 p-4 bg-neutral-50 rounded-xl">
                  <input type="checkbox" id="canImportExport" checked={formData.can_import_export} onChange={(e) => setFormData(p => ({ ...p, can_import_export: e.target.checked }))} className="w-5 h-5 rounded border-neutral-300 text-primary-500 focus:ring-primary-500" />
                  <div>
                    <label htmlFor="canImportExport" className="text-sm font-medium text-neutral-900 flex items-center gap-2"><Upload className="w-4 h-4" /> Allow Import/Export</label>
                    <p className="text-xs text-neutral-500 mt-0.5">User can import and export customer data</p>
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-3 pt-4">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single Delete Modal */}
      {showDeleteModal && userToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4"><Trash2 className="w-6 h-6 text-red-600" /></div>
              <h2 className="text-lg font-semibold text-center mb-2">Delete User</h2>
              <p className="text-neutral-600 text-center mb-6">Are you sure you want to delete <span className="font-medium">{userToDelete.name}</span>? You can restore them later.</p>
              <div className="flex gap-3">
                <button onClick={() => { setShowDeleteModal(false); setUserToDelete(null); }} className="flex-1 px-4 py-2.5 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={softDeleteUser} className="flex-1 px-4 py-2.5 bg-red-500 text-white rounded-xl hover:bg-red-600">Delete User</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Modal */}
      {showBulkDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4"><Trash2 className="w-6 h-6 text-red-600" /></div>
              <h2 className="text-lg font-semibold text-center mb-2">Delete {selectedUsers.size} Users</h2>
              <p className="text-neutral-600 text-center mb-6">Are you sure you want to delete these users? They will no longer be able to log in. You can restore them later.</p>
              <div className="flex gap-3">
                <button onClick={() => setShowBulkDeleteModal(false)} disabled={bulkActionLoading} className="flex-1 px-4 py-2.5 text-neutral-600 hover:bg-neutral-100 rounded-xl disabled:opacity-50">Cancel</button>
                <button onClick={bulkSoftDelete} disabled={bulkActionLoading} className="flex-1 px-4 py-2.5 bg-red-500 text-white rounded-xl hover:bg-red-600 disabled:opacity-50">
                  {bulkActionLoading ? 'Deleting...' : 'Delete All'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Assign Modal */}
      {showBulkAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6">
              <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center mx-auto mb-4"><UserPlus className="w-6 h-6 text-blue-600" /></div>
              <h2 className="text-lg font-semibold text-center mb-2">Reassign Customers</h2>
              <p className="text-neutral-600 text-center mb-4">Transfer all customers from the {selectedUsers.size} selected user(s) to another user.</p>
              <div className="mb-6">
                <label className="block text-sm font-medium mb-2">Assign to</label>
                <select value={bulkAssignTarget} onChange={(e) => setBulkAssignTarget(e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-primary-500">
                  <option value="">Select a user...</option>
                  {activeUsers.filter(u => !selectedUsers.has(u.id)).map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                </select>
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setShowBulkAssignModal(false); setBulkAssignTarget(''); }} disabled={bulkActionLoading} className="flex-1 px-4 py-2.5 text-neutral-600 hover:bg-neutral-100 rounded-xl disabled:opacity-50">Cancel</button>
                <button onClick={bulkAssignCustomers} disabled={bulkActionLoading || !bulkAssignTarget} className="flex-1 px-4 py-2.5 bg-blue-500 text-white rounded-xl hover:bg-blue-600 disabled:opacity-50">
                  {bulkActionLoading ? 'Reassigning...' : 'Reassign'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Delete Modal */}
      {showPermanentDeleteModal && userToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4"><AlertTriangle className="w-6 h-6 text-red-600" /></div>
              <h2 className="text-lg font-semibold text-center mb-2">Permanently Delete User</h2>
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4">
                <p className="text-red-800 text-sm font-medium">Warning: This action cannot be undone!</p>
                <p className="text-red-700 text-sm mt-1">Their customers will become unassigned.</p>
              </div>
              <p className="text-neutral-600 text-sm mb-4">Type email to confirm: <span className="font-mono font-medium">{userToDelete.email}</span></p>
              <input type="text" value={permanentDeleteConfirm} onChange={(e) => setPermanentDeleteConfirm(e.target.value)} placeholder="Type email to confirm" className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 mb-4" />
              <div className="flex gap-3">
                <button onClick={() => { setShowPermanentDeleteModal(false); setUserToDelete(null); setPermanentDeleteConfirm(''); }} className="flex-1 px-4 py-2.5 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={permanentDeleteUser} disabled={permanentDeleteConfirm !== userToDelete.email} className="flex-1 px-4 py-2.5 bg-red-500 text-white rounded-xl hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed">Delete Forever</button>
              </div>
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
