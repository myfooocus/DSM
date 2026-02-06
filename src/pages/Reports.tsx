import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export default function Reports() {
  const [taskStats, setTaskStats] = useState<{ status: string; count: number }[]>([]);
  const [customerFunnel, setCustomerFunnel] = useState<{ status: string; count: number }[]>([]);
  const [taskTrend, setTaskTrend] = useState<{ date: string; completed: number }[]>([]);
  const [topPerformers, setTopPerformers] = useState<{ name: string; tasks: number }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadReports(); }, []);

  async function loadReports() {
    try {
      const [tasks, customers, users] = await Promise.all([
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
        name: users.data?.find(u => u.id === id)?.name || 'Unknown',
        tasks: count,
      })).sort((a, b) => b.tasks - a.tasks).slice(0, 5);
      setTopPerformers(performers);
    } finally { setLoading(false); }
  }

  const COLORS = ['#0066FF', '#10B981', '#F59E0B', '#EF4444', '#A3A3A3'];

  if (loading) return <div className="animate-pulse"><div className="h-8 bg-neutral-200 rounded w-32"></div></div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-neutral-900">Reports & Analytics</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Task Status */}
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

        {/* Customer Funnel */}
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
                  <div className="h-2 rounded-full transition-all" style={{ width: `${customerFunnel[0]?.count ? (stage.count / customerFunnel[0].count) * 100 : 0}%`, backgroundColor: COLORS[i % COLORS.length] }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Task Trend */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
          <h3 className="font-semibold text-neutral-900 mb-4">Task Completion Trend (7 Days)</h3>
          <div className="flex items-end gap-2 h-40">
            {taskTrend.map((day, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full bg-primary-500 rounded-t transition-all" style={{ height: `${Math.max(day.completed * 20, 4)}px` }} />
                <span className="text-xs text-neutral-500">{day.date}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Top Performers */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-neutral-100">
          <h3 className="font-semibold text-neutral-900 mb-4">Top Performers</h3>
          {topPerformers.length === 0 ? (
            <p className="text-neutral-500 text-center py-8">No data yet</p>
          ) : (
            <div className="space-y-3">
              {topPerformers.map((p, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${i === 0 ? 'bg-amber-100 text-amber-700' : i === 1 ? 'bg-neutral-200 text-neutral-600' : i === 2 ? 'bg-orange-100 text-orange-700' : 'bg-neutral-100 text-neutral-500'}`}>{i + 1}</span>
                  <div className="flex-1">
                    <p className="font-medium text-neutral-900">{p.name}</p>
                    <div className="w-full bg-neutral-100 rounded-full h-2 mt-1">
                      <div className="bg-primary-500 h-2 rounded-full" style={{ width: `${(p.tasks / (topPerformers[0]?.tasks || 1)) * 100}%` }} />
                    </div>
                  </div>
                  <span className="text-sm text-neutral-500">{p.tasks} tasks</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
