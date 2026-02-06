import { useEffect, useState } from 'react';
import { supabase, Task, TaskTemplate, Profile } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Plus, Search, Filter, Check, X, Clock, Edit2, Trash2, Video, ExternalLink, Calendar } from 'lucide-react';

interface TaskMeeting {
  id: string;
  task_id: string;
  meeting_url: string;
  topic: string;
  start_time: string;
  duration: number;
}

export default function Tasks() {
  const { profile, isLeader } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [templates, setTemplates] = useState<TaskTemplate[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [meetings, setMeetings] = useState<TaskMeeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [zoomConnected, setZoomConnected] = useState(false);
  const [showZoomModal, setShowZoomModal] = useState(false);
  const [selectedTaskForMeeting, setSelectedTaskForMeeting] = useState<Task | null>(null);
  const [schedulingMeeting, setSchedulingMeeting] = useState(false);

  const [meetingForm, setMeetingForm] = useState({
    topic: '',
    start_time: '',
    duration: 30,
  });

  const [formData, setFormData] = useState<{
    title: string;
    description: string;
    assignee_id: string;
    due_date: string;
    priority: 'high' | 'medium' | 'low';
  }>({
    title: '',
    description: '',
    assignee_id: '',
    due_date: '',
    priority: 'medium',
  });

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    try {
      const [tasksRes, templatesRes, usersRes, meetingsRes] = await Promise.all([
        supabase.from('tasks').select('*').order('created_at', { ascending: false }),
        supabase.from('task_templates').select('*').eq('is_active', true),
        supabase.from('profiles').select('*').eq('status', 'active'),
        supabase.from('task_meetings').select('*'),
      ]);

      const enrichedTasks = (tasksRes.data || []).map(task => ({
        ...task,
        creator_name: usersRes.data?.find(u => u.id === task.creator_id)?.name || 'Unknown',
        assignee_name: usersRes.data?.find(u => u.id === task.assignee_id)?.name || 'Unknown',
      }));

      setTasks(enrichedTasks);
      setTemplates(templatesRes.data || []);
      setUsers(usersRes.data || []);
      setMeetings(meetingsRes.data || []);

      // Check if Zoom is connected
      if (profile?.id) {
        const { data: integration } = await supabase.from('user_integrations').select('*').eq('user_id', profile.id).eq('provider', 'zoom').maybeSingle();
        setZoomConnected(!!integration);
      }
    } finally { setLoading(false); }
  }

  const filteredTasks = tasks.filter(task => {
    const matchesSearch = task.title.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' || task.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;

    const taskData = {
      ...formData,
      creator_id: profile.id,
      assignee_id: formData.assignee_id || profile.id,
      due_date: formData.due_date || null,
    };

    if (editingTask) {
      await supabase.from('tasks').update(taskData).eq('id', editingTask.id);
      await logAction('task.updated', 'task', editingTask.id);
    } else {
      const { data } = await supabase.from('tasks').insert(taskData).select().maybeSingle();
      if (data) await logAction('task.created', 'task', data.id);
    }

    setShowModal(false);
    resetForm();
    loadData();
  }

  async function updateStatus(task: Task, newStatus: string, notes?: string) {
    await supabase.from('tasks').update({ 
      status: newStatus,
      ...(newStatus === 'completed' || newStatus === 'rejected' ? {
        approved_by: profile?.id,
        approved_at: new Date().toISOString(),
        approval_notes: notes,
      } : {})
    }).eq('id', task.id);
    
    await logAction(`task.${newStatus}`, 'task', task.id);
    loadData();
  }

  async function deleteTask(id: string) {
    if (!confirm('Are you sure you want to delete this task?')) return;
    await supabase.from('tasks').delete().eq('id', id);
    await logAction('task.deleted', 'task', id);
    loadData();
  }

  async function logAction(action: string, entityType: string, entityId: string) {
    await supabase.from('audit_logs').insert({
      user_id: profile?.id,
      action,
      entity_type: entityType,
      entity_id: entityId,
    });
  }

  function resetForm() {
    setFormData({ title: '', description: '', assignee_id: '', due_date: '', priority: 'medium' });
    setEditingTask(null);
  }

  function openEdit(task: Task) {
    setEditingTask(task);
    setFormData({
      title: task.title,
      description: task.description || '',
      assignee_id: task.assignee_id,
      due_date: task.due_date ? task.due_date.split('T')[0] : '',
      priority: task.priority,
    });
    setShowModal(true);
  }

  function applyTemplate(template: TaskTemplate) {
    setFormData(prev => ({
      ...prev,
      title: template.name,
      description: template.tasks.map(t => `- ${t.title}: ${t.description}`).join('\n'),
    }));
  }

  function openZoomModal(task: Task) {
    setSelectedTaskForMeeting(task);
    setMeetingForm({
      topic: `Meeting: ${task.title}`,
      start_time: task.due_date ? task.due_date.split('T')[0] + 'T10:00' : '',
      duration: 30,
    });
    setShowZoomModal(true);
  }

  async function scheduleMeeting(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTaskForMeeting || !profile) return;
    
    setSchedulingMeeting(true);
    try {
      // Generate mock Zoom meeting URL (in production, call Zoom API)
      const meetingId = Math.random().toString(36).substring(2, 11);
      const meetingUrl = `https://zoom.us/j/${meetingId}`;

      await supabase.from('task_meetings').insert({
        task_id: selectedTaskForMeeting.id,
        provider: 'zoom',
        meeting_id: meetingId,
        meeting_url: meetingUrl,
        topic: meetingForm.topic,
        start_time: meetingForm.start_time,
        duration: meetingForm.duration,
        created_by: profile.id,
      });

      await logAction('meeting.scheduled', 'task', selectedTaskForMeeting.id);
      setShowZoomModal(false);
      setSelectedTaskForMeeting(null);
      loadData();
    } finally {
      setSchedulingMeeting(false);
    }
  }

  function getTaskMeeting(taskId: string) {
    return meetings.find(m => m.task_id === taskId);
  }

  const statusColors: Record<string, string> = {
    open: 'bg-neutral-100 text-neutral-700',
    in_progress: 'bg-blue-50 text-blue-700',
    pending_approval: 'bg-amber-50 text-amber-700',
    completed: 'bg-green-50 text-green-700',
    rejected: 'bg-red-50 text-red-700',
  };

  const priorityColors: Record<string, string> = {
    high: 'text-red-600',
    medium: 'text-amber-600',
    low: 'text-neutral-500',
  };

  if (loading) {
    return <div className="animate-pulse"><div className="h-8 bg-neutral-200 rounded w-32 mb-6"></div></div>;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-neutral-900">Tasks</h1>
        <button
          onClick={() => { resetForm(); setShowModal(true); }}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600 transition-colors"
        >
          <Plus className="w-4 h-4" /> New Task
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <input
            type="text"
            placeholder="Search tasks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-neutral-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2.5 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="all">All Status</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="completed">Completed</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {/* Task List */}
      <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden">
        {filteredTasks.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-neutral-500">No tasks found</p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {filteredTasks.map(task => {
              const meeting = getTaskMeeting(task.id);
              return (
                <div key={task.id} className="p-4 hover:bg-neutral-50 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-medium text-neutral-900 truncate">{task.title}</h3>
                        <span className={`text-xs font-medium ${priorityColors[task.priority]}`}>
                          {task.priority.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-sm text-neutral-500 line-clamp-1">{task.description}</p>
                      <div className="flex items-center gap-4 mt-2 text-xs text-neutral-400">
                        <span>Assigned to: {task.assignee_name}</span>
                        {task.due_date && (
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(task.due_date).toLocaleDateString()}
                          </span>
                        )}
                        {meeting && (
                          <a href={meeting.meeting_url} target="_blank" rel="noopener noreferrer"
                            className="flex items-center gap-1 text-blue-600 hover:text-blue-700">
                            <Video className="w-3 h-3" />
                            Zoom Meeting
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${statusColors[task.status]}`}>
                        {task.status.replace('_', ' ')}
                      </span>
                      {task.status === 'pending_approval' && isLeader && task.creator_id === profile?.id && (
                        <>
                          <button onClick={() => updateStatus(task, 'completed')}
                            className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg" title="Approve">
                            <Check className="w-4 h-4" />
                          </button>
                          <button onClick={() => updateStatus(task, 'rejected', 'Needs revision')}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg" title="Reject">
                            <X className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      {task.status === 'open' && task.assignee_id === profile?.id && (
                        <button onClick={() => updateStatus(task, 'in_progress')}
                          className="px-2 py-1 text-xs bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100">
                          Start
                        </button>
                      )}
                      {task.status === 'in_progress' && task.assignee_id === profile?.id && (
                        <button onClick={() => updateStatus(task, 'pending_approval')}
                          className="px-2 py-1 text-xs bg-amber-50 text-amber-600 rounded-lg hover:bg-amber-100">
                          Complete
                        </button>
                      )}
                      {zoomConnected && !meeting && (
                        <button onClick={() => openZoomModal(task)}
                          className="p-1.5 text-blue-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg" title="Schedule Zoom Meeting">
                          <Video className="w-4 h-4" />
                        </button>
                      )}
                      <button onClick={() => openEdit(task)} className="p-1.5 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 rounded-lg">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => deleteTask(task.id)} className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Task Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">{editingTask ? 'Edit Task' : 'New Task'}</h2>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {templates.length > 0 && !editingTask && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Use Template</label>
                  <select onChange={(e) => { const t = templates.find(t => t.id === e.target.value); if (t) applyTemplate(t); }}
                    className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                    <option value="">Select a template...</option>
                    {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Title *</label>
                <input type="text" value={formData.title} onChange={(e) => setFormData(p => ({ ...p, title: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Description</label>
                <textarea value={formData.description} onChange={(e) => setFormData(p => ({ ...p, description: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 h-24" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Assign To</label>
                  <select value={formData.assignee_id} onChange={(e) => setFormData(p => ({ ...p, assignee_id: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                    <option value="">Self</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Priority</label>
                  <select value={formData.priority} onChange={(e) => setFormData(p => ({ ...p, priority: e.target.value as 'high' | 'medium' | 'low' }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Due Date</label>
                <input type="date" value={formData.due_date} onChange={(e) => setFormData(p => ({ ...p, due_date: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">{editingTask ? 'Update' : 'Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Zoom Meeting Modal */}
      {showZoomModal && selectedTaskForMeeting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-neutral-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                  <Video className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold">Schedule Zoom Meeting</h2>
                  <p className="text-sm text-neutral-500">For: {selectedTaskForMeeting.title}</p>
                </div>
              </div>
            </div>
            <form onSubmit={scheduleMeeting} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Meeting Topic</label>
                <input type="text" value={meetingForm.topic} onChange={(e) => setMeetingForm(p => ({ ...p, topic: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Start Time</label>
                <input type="datetime-local" value={meetingForm.start_time} onChange={(e) => setMeetingForm(p => ({ ...p, start_time: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Duration (minutes)</label>
                <select value={meetingForm.duration} onChange={(e) => setMeetingForm(p => ({ ...p, duration: parseInt(e.target.value) }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>1 hour</option>
                  <option value={90}>1.5 hours</option>
                  <option value={120}>2 hours</option>
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button type="button" onClick={() => setShowZoomModal(false)} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button type="submit" disabled={schedulingMeeting}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-xl hover:bg-blue-600 disabled:opacity-50">
                  {schedulingMeeting ? 'Scheduling...' : <><Calendar className="w-4 h-4" /> Schedule Meeting</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}