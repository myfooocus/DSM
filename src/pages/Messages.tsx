import { useEffect, useState, useRef } from 'react';
import { supabase, Message, Profile, Announcement } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Send, Users, Megaphone, Plus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

export default function Messages() {
  const { profile, isLeader } = useAuth();
  const [searchParams] = useSearchParams();
  const [users, setUsers] = useState<Profile[]>([]);
  const [conversations, setConversations] = useState<{ user: Profile; lastMessage?: Message; unread: number }[]>([]);
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [activeTab, setActiveTab] = useState<'messages' | 'announcements'>('messages');
  const [showBroadcast, setShowBroadcast] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastContent, setBroadcastContent] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => { loadData(); }, []);
  useEffect(() => { if (selectedUser) loadMessages(selectedUser.id); }, [selectedUser]);
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // Realtime subscription for messages
  useEffect(() => {
    if (!profile?.id) return;
    const channel = supabase.channel('messages-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
        const msg = payload.new as Message;
        if (msg.sender_id === profile.id || msg.receiver_id === profile.id) {
          if (selectedUser && (msg.sender_id === selectedUser.id || msg.receiver_id === selectedUser.id)) {
            setMessages(prev => [...prev, msg]);
          }
          loadData();
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [profile?.id, selectedUser?.id]);
  useEffect(() => {
    const toUser = searchParams.get('to');
    if (toUser && users.length) {
      const user = users.find(u => u.id === toUser);
      if (user) setSelectedUser(user);
    }
  }, [searchParams, users]);

  async function loadData() {
    const [usersRes, announcementsRes] = await Promise.all([
      supabase.from('profiles').select('*').neq('id', profile?.id || ''),
      supabase.from('announcements').select('*').order('created_at', { ascending: false }),
    ]);
    setUsers(usersRes.data || []);
    
    // Build conversations
    const { data: allMessages } = await supabase.from('messages').select('*').or(`sender_id.eq.${profile?.id},receiver_id.eq.${profile?.id}`);
    const convMap = new Map<string, { lastMessage?: Message; unread: number }>();
    (allMessages || []).forEach(m => {
      const otherId = m.sender_id === profile?.id ? m.receiver_id : m.sender_id;
      const existing = convMap.get(otherId);
      if (!existing || new Date(m.created_at) > new Date(existing.lastMessage?.created_at || 0)) {
        convMap.set(otherId, { lastMessage: m, unread: (!m.read_at && m.receiver_id === profile?.id) ? (existing?.unread || 0) + 1 : existing?.unread || 0 });
      }
    });
    
    const convs = (usersRes.data || []).filter(u => convMap.has(u.id)).map(u => ({ user: u, ...convMap.get(u.id)! })).sort((a, b) => new Date(b.lastMessage?.created_at || 0).getTime() - new Date(a.lastMessage?.created_at || 0).getTime());
    setConversations(convs);
    
    const enrichedAnnouncements = (announcementsRes.data || []).map(a => ({
      ...a,
      sender_name: usersRes.data?.find(u => u.id === a.sender_id)?.name || 'System',
    }));
    setAnnouncements(enrichedAnnouncements);
  }

  async function loadMessages(userId: string) {
    const { data } = await supabase.from('messages').select('*')
      .or(`and(sender_id.eq.${profile?.id},receiver_id.eq.${userId}),and(sender_id.eq.${userId},receiver_id.eq.${profile?.id})`)
      .order('created_at', { ascending: true });
    setMessages(data || []);
    // Mark as read
    await supabase.from('messages').update({ read_at: new Date().toISOString() }).eq('sender_id', userId).eq('receiver_id', profile?.id).is('read_at', null);
  }

  async function sendMessage() {
    if (!newMessage.trim() || !selectedUser || !profile) return;
    await supabase.from('messages').insert({ sender_id: profile.id, receiver_id: selectedUser.id, content: newMessage });
    setNewMessage('');
    loadMessages(selectedUser.id);
    loadData();
  }

  async function sendBroadcast() {
    if (!broadcastTitle.trim() || !broadcastContent.trim() || !profile) return;
    await supabase.from('announcements').insert({ sender_id: profile.id, title: broadcastTitle, content: broadcastContent });
    setShowBroadcast(false);
    setBroadcastTitle('');
    setBroadcastContent('');
    loadData();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-neutral-900">Messages</h1>
        {isLeader && (
          <button onClick={() => setShowBroadcast(true)} className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600">
            <Megaphone className="w-4 h-4" /> Broadcast
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-neutral-200">
        <button onClick={() => setActiveTab('messages')} className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${activeTab === 'messages' ? 'border-primary-500 text-primary-600' : 'border-transparent text-neutral-500'}`}>
          Direct Messages
        </button>
        <button onClick={() => setActiveTab('announcements')} className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${activeTab === 'announcements' ? 'border-primary-500 text-primary-600' : 'border-transparent text-neutral-500'}`}>
          Announcements
        </button>
      </div>

      {activeTab === 'messages' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 h-[600px]">
          {/* Conversations */}
          <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden">
            <div className="p-4 border-b border-neutral-100">
              <h3 className="font-medium">Conversations</h3>
            </div>
            <div className="overflow-y-auto h-[calc(100%-57px)]">
              {users.map(user => {
                const conv = conversations.find(c => c.user.id === user.id);
                return (
                  <button key={user.id} onClick={() => setSelectedUser(user)}
                    className={`w-full p-4 flex items-center gap-3 hover:bg-neutral-50 text-left ${selectedUser?.id === user.id ? 'bg-primary-50' : ''}`}>
                    <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-medium">{user.name.charAt(0)}</div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-neutral-900 truncate">{user.name}</p>
                      {conv?.lastMessage && <p className="text-xs text-neutral-500 truncate">{conv.lastMessage.content}</p>}
                    </div>
                    {conv && conv.unread > 0 && (
                      <span className="w-5 h-5 bg-primary-500 text-white text-xs rounded-full flex items-center justify-center">{conv.unread}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chat */}
          <div className="md:col-span-2 bg-white rounded-2xl shadow-sm border border-neutral-100 flex flex-col">
            {selectedUser ? (
              <>
                <div className="p-4 border-b border-neutral-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-medium">{selectedUser.name.charAt(0)}</div>
                    <span className="font-medium">{selectedUser.name}</span>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {messages.map(m => (
                    <div key={m.id} className={`flex ${m.sender_id === profile?.id ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[70%] px-4 py-2 rounded-2xl ${m.sender_id === profile?.id ? 'bg-primary-500 text-white' : 'bg-neutral-100 text-neutral-900'}`}>
                        <p className="text-sm">{m.content}</p>
                        <p className={`text-xs mt-1 ${m.sender_id === profile?.id ? 'text-primary-100' : 'text-neutral-400'}`}>{new Date(m.created_at).toLocaleTimeString()}</p>
                      </div>
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>
                <div className="p-4 border-t border-neutral-100">
                  <div className="flex gap-2">
                    <input type="text" value={newMessage} onChange={(e) => setNewMessage(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                      placeholder="Type a message..." className="flex-1 px-4 py-2.5 rounded-xl border border-neutral-200" />
                    <button onClick={sendMessage} className="p-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600"><Send className="w-5 h-5" /></button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-neutral-500">Select a conversation</div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-neutral-100">
          <div className="divide-y divide-neutral-100">
            {announcements.length === 0 ? (
              <p className="p-8 text-center text-neutral-500">No announcements yet</p>
            ) : (
              announcements.map(a => (
                <div key={a.id} className="p-6">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="font-semibold text-neutral-900">{a.title}</span>
                    <span className="text-xs text-neutral-400">from {a.sender_name}</span>
                  </div>
                  <p className="text-neutral-600 whitespace-pre-wrap">{a.content}</p>
                  <p className="text-xs text-neutral-400 mt-2">{new Date(a.created_at).toLocaleString()}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Broadcast Modal */}
      {showBroadcast && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
            <div className="p-6 border-b border-neutral-100"><h2 className="text-lg font-semibold">New Broadcast</h2></div>
            <div className="p-6 space-y-4">
              <div><label className="block text-sm font-medium mb-1">Title</label><input type="text" value={broadcastTitle} onChange={(e) => setBroadcastTitle(e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" /></div>
              <div><label className="block text-sm font-medium mb-1">Message</label><textarea value={broadcastContent} onChange={(e) => setBroadcastContent(e.target.value)} className="w-full px-4 py-3 rounded-xl border border-neutral-200 h-32" /></div>
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowBroadcast(false)} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={sendBroadcast} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">Send Broadcast</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
