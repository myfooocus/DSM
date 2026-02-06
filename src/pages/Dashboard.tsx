import { useEffect, useState } from 'react';
import { supabase, Task, Customer, AuditLog, Profile } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { CheckCircle, Users, UserCircle, TrendingUp, Clock, AlertCircle, BarChart3, Target, Award, Crown, User } from 'lucide-react';

interface DashboardStats {
  totalTasks: number;
  completedTasks: number;
  pendingApproval: number;
  totalCustomers: number;
  totalBuyers: number;
  totalLeaders: number;
  activeUsers: number;
  conversionRate: number;
  customersByStatus: Record<string, number>;
}

interface TopPerformer {
  id: string;
  name: string;
  conversions: number;
  totalCustomers: number;
}

export default function Dashboard() {
  const { profile, isAdmin, isLeader } = useAuth();
  const [stats, setStats] = useState<DashboardStats>({
    totalTasks: 0, completedTasks: 0, pendingApproval: 0, totalCustomers: 0, totalBuyers: 0, totalLeaders: 0, activeUsers: 0, conversionRate: 0, customersByStatus: {},
  });
  const [recentTasks, setRecentTasks] = useState<Task[]>([]);
  const [recentLogs, setRecentLogs] = useState<AuditLog[]>([]);
  const [topPerformers, setTopPerformers] = useState<TopPerformer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { if (profile) loadDashboard(); }, [profile]);

  // Get downline IDs for a user (recursive)
  function getDownlineIds(userId: string, allUsers: Profile[]): string[] {
    const direct = allUsers.filter(u => u.upline_id === userId).map(u => u.id);
    const nested = direct.flatMap(id => getDownlineIds(id, allUsers));
    return [...direct, ...nested];
  }

  async function loadDashboard() {
    if (!profile) return;
    try {
      const { data: allUsers } = await supabase.from('profiles').select('*');
      const { data: allTasks } = await supabase.from('tasks').select('*');
      const { data: allCustomers } = await supabase.from('customers').select('*');
      const { data: logsData } = await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(10);

      const users = allUsers || [];
      let tasks = allTasks || [];
      let customers = allCustomers || [];

      // Filter based on role
      if (profile.role === 'member') {
        // Member sees only own data
        tasks = tasks.filter(t => t.assignee_id === profile.id || t.creator_id === profile.id);
        customers = customers.filter(c => c.owner_id === profile.id || c.is_shared);
      } else if (profile.role === 'leader') {
        // Leader sees own + downline data
        const downlineIds = getDownlineIds(profile.id, users);
        const allowedIds = [profile.id, ...downlineIds];
        tasks = tasks.filter(t => allowedIds.includes(t.assignee_id) || allowedIds.includes(t.creator_id));
        customers = customers.filter(c => allowedIds.includes(c.owner_id) || c.is_shared);
      }
      // Admin sees all

      const completedTasks = tasks.filter(t => t.status === 'completed').length;
      const pendingApproval = tasks.filter(t => t.status === 'pending_approval').length;
      const convertedCustomers = customers.filter(c => c.status === 'customer').length;
      const activeUsers = users.filter(u => u.status === 'active').length;

      // Customer pipeline stats
      const customersByStatus: Record<string, number> = {};
      ['lead', 'contacted', 'interested', 'customer', 'inactive'].forEach(status => {
        customersByStatus[status] = customers.filter(c => c.status === status).length;
      });

      // Customer type counts
      const totalBuyers = customers.filter(c => (c.customer_type || 'buyer') === 'buyer').length;
      const totalLeaders = customers.filter(c => c.customer_type === 'leader').length;

      setStats({
        totalTasks: tasks.length,
        completedTasks,
        pendingApproval,
        totalCustomers: customers.length,
        totalBuyers,
        totalLeaders,
        activeUsers,
        conversionRate: customers.length ? Math.round((convertedCustomers / customers.length) * 100) : 0,
        customersByStatus,
      });

      // Recent tasks based on role
      const recentTasksFiltered = tasks.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 5);
      setRecentTasks(recentTasksFiltered);

      // Audit logs (admin sees all, others see own)
      let logs = logsData || [];
      if (!isAdmin) {
        logs = logs.filter(l => l.user_id === profile.id);
      }
      setRecentLogs(logs.slice(0, 5));

      // Top performers (admin/leader only)
      if (isAdmin || isLeader) {
        const userIds = isAdmin ? users.map(u => u.id) : [profile.id, ...getDownlineIds(profile.id, users)];
        const relevantCustomers = isAdmin ? (allCustomers || []) : (allCustomers || []).filter(c => userIds.includes(c.owner_id));
        
        const performerMap: Record<string, { conversions: number; total: number }> = {};
        relevantCustomers.forEach(c => {
          if (!performerMap[c.owner_id]) performerMap[c.owner_id] = { conversions: 0, total: 0 };
          performerMap[c.owner_id].total++;
          if (c.status === 'customer') performerMap[c.owner_id].conversions++;
        });

        const performers = Object.entries(performerMap)
          .map(([id, data]) => ({
            id,
            name: users.find(u => u.id === id)?.name || 'Unknown',
            conversions: data.conversions,
            totalCustomers: data.total,
          }))
          .sort((a, b) => b.conversions - a.conversions)
          .slice(0, 5);

        setTopPerformers(performers);
      }
    } finally {
      setLoading(false);
    }
  }

  const statCards = isAdmin ? [
    { label: 'Total Users', value: stats.activeUsers, icon: Users, color: 'text-blue-600 bg-blue-50' },
    { label: 'Total Customers', value: stats.totalCustomers, icon: UserCircle, color: 'text-purple-600 bg-purple-50' },
    { label: 'Total Buyers', value: stats.totalBuyers, icon: User, color: 'text-sky-600 bg-sky-50' },
    { label: 'Total Leaders', value: stats.totalLeaders, icon: Crown, color: 'text-amber-600 bg-amber-50' },
    { label: 'Tasks Completed', value: `${stats.completedTasks}/${stats.totalTasks}`, icon: CheckCircle, color: 'text-green-600 bg-green-50' },
    { label: 'Conversion Rate', value: `${stats.conversionRate}%`, icon: TrendingUp, color: 'text-rose-600 bg-rose-50' },
  ] : [
    { label: 'My Customers', value: stats.totalCustomers, icon: UserCircle, color: 'text-purple-600 bg-purple-50' },
    { label: 'My Buyers', value: stats.totalBuyers, icon: User, color: 'text-sky-600 bg-sky-50' },
    { label: 'My Leaders', value: stats.totalLeaders, icon: Crown, color: 'text-amber-600 bg-amber-50' },
    { label: 'Task Completion', value: `${stats.totalTasks > 0 ? Math.round((stats.completedTasks / stats.totalTasks) * 100) : 0}%`, icon: CheckCircle, color: 'text-green-600 bg-green-50' },
    { label: 'Conversions', value: stats.customersByStatus.customer || 0, icon: Target, color: 'text-blue-600 bg-blue-50' },
    { label: 'Conversion Rate', value: `${stats.conversionRate}%`, icon: TrendingUp, color: 'text-rose-600 bg-rose-50' },
  ];

  if (loading) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="h-8 bg-neutral-200 rounded w-48"></div>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">{[1,2,3,4,5,6].map(i => <div key={i} className="h-28 bg-neutral-200 rounded-2xl"></div>)}</div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-neutral-900">Welcome back, {profile?.name}</h1>
        <p className="text-neutral-500 mt-1">
          {isAdmin ? "System-wide overview of all team activity." : isLeader ? "Your team's performance overview." : "Your personal dashboard."}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {statCards.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-white rounded-2xl p-4 shadow-sm border border-neutral-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-neutral-500">{label}</p>
                <p className="text-2xl font-bold text-neutral-900 mt-1">{value}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color}`}><Icon className="w-5 h-5" /></div>
            </div>
          </div>
        ))}
      </div>

      {/* Pipeline Overview (visible to all) */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
        <div className="flex items-center gap-2 mb-4">
          <BarChart3 className="w-5 h-5 text-neutral-600" />
          <h2 className="text-lg font-semibold text-neutral-900">Customer Pipeline</h2>
        </div>
        <div className="grid grid-cols-5 gap-4">
          {[
            { key: 'lead', label: 'Leads', color: 'bg-neutral-100 text-neutral-700' },
            { key: 'contacted', label: 'Contacted', color: 'bg-blue-50 text-blue-700' },
            { key: 'interested', label: 'Interested', color: 'bg-purple-50 text-purple-700' },
            { key: 'customer', label: 'Customers', color: 'bg-green-50 text-green-700' },
            { key: 'inactive', label: 'Inactive', color: 'bg-red-50 text-red-700' },
          ].map(({ key, label, color }) => (
            <div key={key} className={`rounded-xl p-4 ${color}`}>
              <p className="text-2xl font-bold">{stats.customersByStatus[key] || 0}</p>
              <p className="text-sm mt-1">{label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Approvals */}
        {stats.pendingApproval > 0 && (
          <div className="bg-amber-50 border border-amber-100 rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <AlertCircle className="w-5 h-5 text-amber-600" />
              <h2 className="text-lg font-semibold text-amber-900">Pending Approvals</h2>
            </div>
            <p className="text-amber-700">You have <span className="font-bold">{stats.pendingApproval}</span> tasks waiting for approval.</p>
          </div>
        )}

        {/* Top Performers (Admin/Leader) */}
        {(isAdmin || isLeader) && topPerformers.length > 0 && (
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
            <div className="flex items-center gap-2 mb-4">
              <Award className="w-5 h-5 text-amber-500" />
              <h2 className="text-lg font-semibold text-neutral-900">Top Performers</h2>
            </div>
            <div className="space-y-3">
              {topPerformers.map((performer, idx) => (
                <div key={performer.id} className="flex items-center justify-between py-2 border-b border-neutral-50 last:border-0">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${idx === 0 ? 'bg-amber-100 text-amber-700' : idx === 1 ? 'bg-neutral-200 text-neutral-600' : idx === 2 ? 'bg-orange-100 text-orange-700' : 'bg-neutral-100 text-neutral-500'}`}>
                      {idx + 1}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-neutral-900">{performer.name}</p>
                      <p className="text-xs text-neutral-500">{performer.totalCustomers} customers</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-green-600">{performer.conversions}</p>
                    <p className="text-xs text-neutral-500">conversions</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Tasks */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4">Recent Tasks</h2>
          <div className="space-y-3">
            {recentTasks.length === 0 ? (
              <p className="text-neutral-500 text-sm">No tasks yet</p>
            ) : (
              recentTasks.map(task => (
                <div key={task.id} className="flex items-center justify-between py-2 border-b border-neutral-50 last:border-0">
                  <div>
                    <p className="text-sm font-medium text-neutral-900">{task.title}</p>
                    <p className="text-xs text-neutral-500">{task.due_date ? new Date(task.due_date).toLocaleDateString() : 'No due date'}</p>
                  </div>
                  <span className={`px-2 py-1 text-xs rounded-full ${
                    task.status === 'completed' ? 'bg-green-50 text-green-700' :
                    task.status === 'pending_approval' ? 'bg-amber-50 text-amber-700' :
                    task.status === 'in_progress' ? 'bg-blue-50 text-blue-700' :
                    'bg-neutral-100 text-neutral-600'
                  }`}>
                    {task.status.replace('_', ' ')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4">
            {isAdmin ? 'System Activity' : 'Recent Activity'}
          </h2>
          <div className="space-y-3">
            {recentLogs.length === 0 ? (
              <p className="text-neutral-500 text-sm">No activity recorded yet</p>
            ) : (
              recentLogs.map(log => (
                <div key={log.id} className="flex items-start gap-3 py-2 border-b border-neutral-50 last:border-0">
                  <Clock className="w-4 h-4 text-neutral-400 mt-0.5" />
                  <div>
                    <p className="text-sm text-neutral-700">{log.action}</p>
                    <p className="text-xs text-neutral-400">{new Date(log.created_at).toLocaleString()}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
