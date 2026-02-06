import { useEffect, useState } from 'react';
import { supabase, Profile } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { ChevronRight, ChevronDown, UserPlus, MessageCircle, Users, HelpCircle, X, Search, Filter } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface TeamMember extends Profile {
  children?: TeamMember[];
  expanded?: boolean;
  taskCount?: number;
  customerCount?: number;
}

export default function Team() {
  const { profile, isAdmin } = useAuth();
  const [allUsers, setAllUsers] = useState<Profile[]>([]);
  const [myTeam, setMyTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [availableUsers, setAvailableUsers] = useState<Profile[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [adminViewUser, setAdminViewUser] = useState<string>('');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => { loadTeam(); }, [profile?.id, adminViewUser]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); } }, [toast]);

  async function loadTeam() {
    if (!profile) return;
    setLoading(true);
    try {
      const [usersRes, tasksRes, customersRes] = await Promise.all([
        supabase.from('profiles').select('*').is('deleted_at', null).eq('status', 'active'),
        supabase.from('tasks').select('assignee_id, status'),
        supabase.from('customers').select('owner_id'),
      ]);
      
      const users = usersRes.data || [];
      setAllUsers(users);

      // Determine whose team to show
      const viewingUserId = isAdmin && adminViewUser ? adminViewUser : profile.id;

      // Build team tree - only show direct and indirect downline
      const team = buildTeamTree(users, viewingUserId, tasksRes.data || [], customersRes.data || []);
      setMyTeam(team);

      // Available users for adding (not already in someone's team, not the current user)
      const available = users.filter(u => 
        u.id !== profile.id && 
        !u.upline_id && 
        u.role !== 'admin'
      );
      setAvailableUsers(available);
    } finally { setLoading(false); }
  }

  function buildTeamTree(users: Profile[], userId: string, tasks: any[], customers: any[]): TeamMember[] {
    // Find direct reports (users whose upline_id is userId)
    const directReports = users.filter(u => u.upline_id === userId);
    
    return directReports.map(user => {
      const children = buildTeamTree(users, user.id, tasks, customers);
      return {
        ...user,
        children,
        expanded: true,
        taskCount: tasks.filter(t => t.assignee_id === user.id && t.status === 'completed').length,
        customerCount: customers.filter(c => c.owner_id === user.id).length,
      };
    });
  }

  function countTotalTeam(members: TeamMember[]): number {
    return members.reduce((acc, m) => acc + 1 + countTotalTeam(m.children || []), 0);
  }

  function toggleExpand(id: string, list: TeamMember[]): TeamMember[] {
    return list.map(m => ({
      ...m,
      expanded: m.id === id ? !m.expanded : m.expanded,
      children: m.children ? toggleExpand(id, m.children) : [],
    }));
  }

  async function addToTeam() {
    if (!selectedUserId || !profile) return;
    
    const { error } = await supabase.from('profiles').update({ upline_id: profile.id }).eq('id', selectedUserId);
    
    if (error) {
      setToast('Failed to add team member');
      return;
    }
    
    await supabase.from('audit_logs').insert({
      user_id: profile.id,
      action: 'team.member_added',
      entity_type: 'user',
      entity_id: selectedUserId,
    });
    
    setToast('Team member added successfully!');
    setShowAddModal(false);
    setSelectedUserId('');
    loadTeam();
  }

  async function removeFromTeam(memberId: string) {
    const { error } = await supabase.from('profiles').update({ upline_id: null }).eq('id', memberId);
    if (error) {
      console.error('Failed to remove team member:', error);
      setToast('Failed to remove team member');
      return;
    }
    await supabase.from('audit_logs').insert({
      user_id: profile?.id,
      action: 'team.member_removed',
      entity_type: 'user',
      entity_id: memberId,
    });
    setToast('Team member removed');
    loadTeam();
  }

  function renderTreeNode(member: TeamMember, depth = 0) {
    const hasChildren = member.children && member.children.length > 0;
    return (
      <div key={member.id}>
        <div 
          className={`flex items-center gap-3 p-3 hover:bg-neutral-50 rounded-xl transition-colors group`}
          style={{ paddingLeft: `${depth * 28 + 12}px` }}
        >
          {/* Expand/collapse or indent */}
          {hasChildren ? (
            <button onClick={() => setMyTeam(toggleExpand(member.id, myTeam))} className="p-1 hover:bg-neutral-100 rounded text-neutral-400">
              {member.expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          ) : <div className="w-6" />}
          
          {/* Hierarchy line indicator */}
          {depth > 0 && (
            <div className="absolute left-0 h-full border-l-2 border-neutral-200" style={{ left: `${depth * 28 + 6}px` }} />
          )}
          
          <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-medium shrink-0">
            {member.name.charAt(0)}
          </div>
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-medium text-neutral-900 truncate">{member.name}</span>
              <span className={`px-2 py-0.5 text-xs rounded-full shrink-0 ${
                member.role === 'admin' ? 'bg-purple-50 text-purple-700' :
                member.role === 'leader' ? 'bg-blue-50 text-blue-700' :
                'bg-neutral-100 text-neutral-600'
              }`}>{member.role}</span>
            </div>
            <p className="text-sm text-neutral-500 truncate">{member.email}</p>
          </div>

          <div className="flex items-center gap-3 text-sm text-neutral-500 shrink-0">
            <div className="text-right hidden sm:block">
              <p className="text-neutral-700 font-medium">{member.taskCount}</p>
              <p className="text-xs">tasks done</p>
            </div>
            <div className="text-right hidden sm:block">
              <p className="text-neutral-700 font-medium">{member.customerCount}</p>
              <p className="text-xs">customers</p>
            </div>
            <button 
              onClick={() => navigate(`/messages?to=${member.id}`)}
              className="p-2 hover:bg-primary-50 hover:text-primary-600 rounded-lg"
              title="Send Message"
            >
              <MessageCircle className="w-4 h-4" />
            </button>
            {depth === 0 && (
              <button 
                onClick={() => removeFromTeam(member.id)}
                className="p-2 text-neutral-400 hover:bg-red-50 hover:text-red-600 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                title="Remove from team"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        {hasChildren && member.expanded && (
          <div className="relative">
            {member.children!.map(c => renderTreeNode(c, depth + 1))}
          </div>
        )}
      </div>
    );
  }

  const totalTeamSize = countTotalTeam(myTeam);
  const viewingUserName = isAdmin && adminViewUser ? allUsers.find(u => u.id === adminViewUser)?.name : null;
  const filteredAvailable = availableUsers.filter(u => 
    u.name.toLowerCase().includes(search.toLowerCase()) || 
    u.email.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <div className="animate-pulse"><div className="h-8 bg-neutral-200 rounded w-32"></div></div>;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">
            {viewingUserName ? `${viewingUserName}'s Team` : 'My Team'}
          </h1>
          <p className="text-sm text-neutral-500 mt-1 flex items-center gap-1">
            <HelpCircle className="w-4 h-4" />
            Your team members are people who report directly to you
          </p>
        </div>
        <button 
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600 transition-colors"
        >
          <UserPlus className="w-4 h-4" /> Add Team Member
        </button>
      </div>

      {/* Admin: Filter by user */}
      {isAdmin && (
        <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <Filter className="w-5 h-5 text-blue-600" />
            <span className="text-sm font-medium text-blue-800">Admin View:</span>
            <select 
              value={adminViewUser} 
              onChange={(e) => setAdminViewUser(e.target.value)}
              className="flex-1 max-w-xs px-3 py-1.5 rounded-lg border border-blue-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">My Team</option>
              {allUsers.filter(u => u.id !== profile?.id).map(u => (
                <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
              ))}
            </select>
            {adminViewUser && (
              <button onClick={() => setAdminViewUser('')} className="text-sm text-blue-600 hover:underline">
                Reset
              </button>
            )}
          </div>
        </div>
      )}

      {/* Team Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-neutral-100">
          <p className="text-2xl font-bold text-neutral-900">{myTeam.length}</p>
          <p className="text-sm text-neutral-500">Direct Reports</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-neutral-100">
          <p className="text-2xl font-bold text-neutral-900">{totalTeamSize}</p>
          <p className="text-sm text-neutral-500">Total Team Size</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-neutral-100">
          <p className="text-2xl font-bold text-neutral-900">{myTeam.reduce((a, m) => a + (m.taskCount || 0), 0)}</p>
          <p className="text-sm text-neutral-500">Tasks Completed</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-neutral-100">
          <p className="text-2xl font-bold text-neutral-900">{myTeam.reduce((a, m) => a + (m.customerCount || 0), 0)}</p>
          <p className="text-sm text-neutral-500">Total Customers</p>
        </div>
      </div>

      {/* Team Tree */}
      <div className="bg-white rounded-2xl shadow-sm border border-neutral-100">
        {myTeam.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-neutral-100 flex items-center justify-center mx-auto mb-4">
              <Users className="w-8 h-8 text-neutral-400" />
            </div>
            <h3 className="text-lg font-medium text-neutral-900 mb-2">No team members yet</h3>
            <p className="text-neutral-500 mb-6 max-w-sm mx-auto">
              Start building your team by adding members who will report to you. You'll be able to track their progress and communicate with them.
            </p>
            <button 
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600"
            >
              <UserPlus className="w-4 h-4" /> Add Your First Team Member
            </button>
          </div>
        ) : (
          <div className="p-4">
            {myTeam.map(m => renderTreeNode(m))}
          </div>
        )}
      </div>

      {/* Add Team Member Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">Add Team Member</h2>
              <button onClick={() => { setShowAddModal(false); setSearch(''); setSelectedUserId(''); }} className="p-1 text-neutral-400 hover:text-neutral-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <p className="text-sm text-neutral-600 mb-4">
                Select a user to add to your team. They will report directly to you and appear in your team hierarchy.
              </p>
              
              {/* Search */}
              <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                <input 
                  type="text" 
                  placeholder="Search users..." 
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              
              {/* User List */}
              <div className="max-h-64 overflow-y-auto border border-neutral-200 rounded-xl divide-y divide-neutral-100">
                {filteredAvailable.length === 0 ? (
                  <p className="p-4 text-center text-neutral-500 text-sm">
                    {availableUsers.length === 0 ? 'No available users to add' : 'No users match your search'}
                  </p>
                ) : (
                  filteredAvailable.map(user => (
                    <label 
                      key={user.id}
                      className={`flex items-center gap-3 p-3 cursor-pointer hover:bg-neutral-50 ${selectedUserId === user.id ? 'bg-primary-50' : ''}`}
                    >
                      <input 
                        type="radio" 
                        name="teamMember"
                        checked={selectedUserId === user.id}
                        onChange={() => setSelectedUserId(user.id)}
                        className="w-4 h-4 text-primary-500"
                      />
                      <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 text-sm font-medium">
                        {user.name.charAt(0)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-neutral-900 truncate">{user.name}</p>
                        <p className="text-sm text-neutral-500 truncate">{user.email}</p>
                      </div>
                      <span className={`px-2 py-0.5 text-xs rounded-full ${
                        user.role === 'leader' ? 'bg-blue-50 text-blue-700' : 'bg-neutral-100 text-neutral-600'
                      }`}>{user.role}</span>
                    </label>
                  ))
                )}
              </div>
              
              <div className="flex justify-end gap-3 mt-6">
                <button onClick={() => { setShowAddModal(false); setSearch(''); setSelectedUserId(''); }} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">
                  Cancel
                </button>
                <button 
                  onClick={addToTeam}
                  disabled={!selectedUserId}
                  className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Add to Team
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-3 bg-green-600 text-white rounded-xl shadow-lg animate-in slide-in-from-bottom-2">
          {toast}
        </div>
      )}
    </div>
  );
}
