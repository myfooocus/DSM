import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { 
  Plus, Star, FileText, Video, Link as LinkIcon, Trash2, Eye, Search,
  Folder, FolderOpen, FolderPlus, ChevronRight, X, Edit2,
  ExternalLink, Upload, Move, Play, Globe
} from 'lucide-react';

type ContentTab = 'document' | 'link';

interface ContentFolder {
  id: string;
  name: string;
  parent_id: string | null;
  content_type: string;
  user_id: string;
}

interface ContentCategory {
  id: string;
  name: string;
  content_type: string | null;
  is_default: boolean;
}

interface ContentItem {
  id: string;
  title: string;
  description?: string;
  content_type: string;
  url?: string;
  file_path?: string;
  favicon_url?: string;
  folder_id?: string;
  category?: string;
  version: number;
  view_count: number;
  created_by: string;
  created_at: string;
  is_favorited?: boolean;
}

const SUPABASE_URL = 'https://suagbtldabbgjshxvmbf.supabase.co';

// Preview Tooltip Component
function PreviewTooltip({ item, children }: { item: ContentItem; children: React.ReactNode }) {
  const [show, setShow] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleMouseEnter = (e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setPosition({ x: rect.left, y: rect.top - 10 });
    timeoutRef.current = setTimeout(() => setShow(true), 300);
  };

  const handleMouseLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setShow(false);
  };

  const getPreviewContent = () => {
    if (item.content_type === 'document') {
      const isPdf = item.url?.toLowerCase().endsWith('.pdf') || item.file_path?.toLowerCase().endsWith('.pdf');
      return (
        <div className="w-48 h-32 bg-neutral-100 rounded-lg flex flex-col items-center justify-center">
          {isPdf && item.url ? (
            <iframe src={`${item.url}#page=1&view=FitH`} className="w-full h-full rounded-lg" title="PDF Preview" />
          ) : (
            <>
              <FileText className="w-10 h-10 text-neutral-400 mb-2" />
              <span className="text-xs text-neutral-500">{item.title.split('.').pop()?.toUpperCase() || 'DOC'}</span>
            </>
          )}
        </div>
      );
    }

    if (item.content_type === 'video') {
      const videoId = item.url?.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|vimeo\.com\/)([a-zA-Z0-9_-]+)/)?.[1];
      const isYoutube = item.url?.includes('youtube') || item.url?.includes('youtu.be');
      return (
        <div className="w-48 h-28 bg-neutral-900 rounded-lg flex items-center justify-center overflow-hidden">
          {videoId && isYoutube ? (
            <img src={`https://img.youtube.com/vi/${videoId}/mqdefault.jpg`} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="flex flex-col items-center">
              <Play className="w-8 h-8 text-white/80" />
              <span className="text-xs text-white/60 mt-1">Video</span>
            </div>
          )}
        </div>
      );
    }

    if (item.content_type === 'link') {
      const hostname = item.url ? new URL(item.url).hostname : '';
      return (
        <div className="w-56 bg-white rounded-lg border border-neutral-200 overflow-hidden">
          <div className="h-24 bg-gradient-to-br from-neutral-100 to-neutral-200 flex items-center justify-center">
            {item.favicon_url ? (
              <img src={item.favicon_url} alt="" className="w-12 h-12" onError={(e) => (e.currentTarget.style.display = 'none')} />
            ) : (
              <Globe className="w-10 h-10 text-neutral-400" />
            )}
          </div>
          <div className="p-2">
            <p className="text-xs font-medium text-neutral-700 truncate">{item.title}</p>
            <p className="text-xs text-neutral-400 truncate">{hostname}</p>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave} className="relative">
      {children}
      {show && (
        <div 
          className="fixed z-[100] shadow-xl rounded-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          style={{ 
            left: Math.min(position.x, window.innerWidth - 240),
            top: Math.max(position.y - 160, 10),
          }}
        >
          {getPreviewContent()}
        </div>
      )}
    </div>
  );
}

export default function Content() {
  const { profile, isAdmin } = useAuth();
  const [content, setContent] = useState<ContentItem[]>([]);
  const [folders, setFolders] = useState<ContentFolder[]>([]);
  const [categories, setCategories] = useState<ContentCategory[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ContentTab>('document');
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFavorites, setShowFavorites] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 3000); };
  
  // Modals
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [showContentModal, setShowContentModal] = useState(false);
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<ContentFolder | null>(null);
  const [editingContent, setEditingContent] = useState<ContentItem | null>(null);
  const [movingContent, setMovingContent] = useState<ContentItem | null>(null);
  
  // Form state
  const [folderName, setFolderName] = useState('');
  const [parentFolderId, setParentFolderId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ title: '', description: '', url: '', folder_id: '', category: '' });
  
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Use ref to track current activeTab for callbacks
  const activeTabRef = useRef(activeTab);
  const selectedFolderRef = useRef(selectedFolder);
  const profileRef = useRef(profile);
  
  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);
  useEffect(() => { selectedFolderRef.current = selectedFolder; }, [selectedFolder]);
  useEffect(() => { profileRef.current = profile; }, [profile]);

  useEffect(() => { loadData(); }, [profile?.id]);

  async function loadData() {
    try {
      const [contentRes, foldersRes, categoriesRes] = await Promise.all([
        supabase.from('content').select('*').order('created_at', { ascending: false }),
        supabase.from('content_folders').select('*').order('name'),
        supabase.from('content_categories').select('*').order('name'),
      ]);
      
      let favIds: string[] = [];
      if (profile?.id) {
        const favsRes = await supabase.from('content_favorites').select('content_id').eq('user_id', profile.id);
        favIds = (favsRes.data || []).map(f => f.content_id);
      }
      
      setFavorites(favIds);
      setContent((contentRes.data || []).map(c => ({ ...c, is_favorited: favIds.includes(c.id) })));
      setFolders(foldersRes.data || []);
      setCategories(categoriesRes.data || []);
    } finally { setLoading(false); }
  }

  // Fetch metadata for links
  const fetchMetadata = async (url: string): Promise<{ title: string; favicon_url: string }> => {
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/fetch-metadata`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });
      const data = await res.json();
      return { 
        title: data.title || new URL(url).hostname, 
        favicon_url: data.favicon_url || `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=64`
      };
    } catch { 
      const hostname = new URL(url).hostname;
      return { title: hostname, favicon_url: `https://www.google.com/s2/favicons?domain=${hostname}&sz=64` }; 
    }
  };

  // Drag & Drop handlers
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (dropZoneRef.current && !dropZoneRef.current.contains(e.relatedTarget as Node)) {
      setIsDragging(false);
    }
  }, []);

  const isValidUrl = (str: string): boolean => {
    try { new URL(str); return true; } catch { return false; }
  };

  // Helper to check file types more broadly
  const isDocumentFile = (file: File): boolean => {
    const type = file.type.toLowerCase();
    const name = file.name.toLowerCase();
    return type === 'application/pdf' || 
           type.includes('word') || 
           type.includes('document') ||
           type.includes('msword') ||
           type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
           type === 'application/vnd.ms-excel' ||
           type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
           type === 'application/vnd.ms-powerpoint' ||
           type === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
           name.endsWith('.pdf') ||
           name.endsWith('.doc') ||
           name.endsWith('.docx') ||
           name.endsWith('.xls') ||
           name.endsWith('.xlsx') ||
           name.endsWith('.ppt') ||
           name.endsWith('.pptx') ||
           name.endsWith('.txt');
  };

  const isVideoFile = (file: File): boolean => {
    const type = file.type.toLowerCase();
    const name = file.name.toLowerCase();
    return type.startsWith('video/') ||
           name.endsWith('.mp4') ||
           name.endsWith('.mov') ||
           name.endsWith('.avi') ||
           name.endsWith('.mkv') ||
           name.endsWith('.webm');
  };

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const files = Array.from(e.dataTransfer.files);
    const text = e.dataTransfer.getData('text/plain') || e.dataTransfer.getData('text/uri-list');
    
    const currentTab = activeTabRef.current;
    const currentFolder = selectedFolderRef.current;
    const currentProfile = profileRef.current;
    
    if (files.length > 0) {
      await handleFileUploadWithParams(files, currentTab, currentFolder, currentProfile?.id);
    } else if (text && isValidUrl(text)) {
      if (currentTab === 'link') {
        await addLinkWithParams(text, currentFolder, currentProfile?.id);
      }
    }
  }, []);

  const handlePaste = useCallback(async (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData('text');
    const currentTab = activeTabRef.current;
    const currentFolder = selectedFolderRef.current;
    const currentProfile = profileRef.current;
    
    if (isValidUrl(text)) {
      e.preventDefault();
      if (currentTab === 'link') {
        await addLinkWithParams(text, currentFolder, currentProfile?.id);
      }
    }
  }, []);

  const handleFileUploadWithParams = async (files: File[], tabType: ContentTab, folderId: string | null, userId?: string) => {
    if (!userId) return;
    setUploading(true);
    
    let uploadedCount = 0;
    
    for (const file of files) {
      const isDocument = isDocumentFile(file);
      
      if (!isDocument) {
        console.log('Skipping non-document file:', file.name);
        continue;
      }
      
      const fileName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      
      try {
        const { data, error } = await supabase.storage
          .from('content-files')
          .upload(fileName, file);
        
        if (error) {
          console.error('Upload error:', error);
          continue;
        }
        
        if (data) {
          const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/content-files/${data.path}`;
          const { error: insertError } = await supabase.from('content').insert({
            title: file.name,
            content_type: 'document',
            url: publicUrl,
            file_path: data.path,
            folder_id: folderId,
            created_by: userId,
            version: 1,
            view_count: 0
          });
          
          if (insertError) {
            console.error('Insert error:', insertError);
            showToast(`Error saving: ${insertError.message}`);
          } else {
            uploadedCount++;
          }
        }
      } catch (err) {
        console.error('Upload exception:', err);
      }
    }
    
    setUploading(false);
    if (uploadedCount > 0) {
      showToast(`✓ Uploaded ${uploadedCount} file(s)`);
      await loadData();
    } else {
      showToast('No valid documents were uploaded');
    }
  };

  const handleFileUpload = async (files: File[]) => {
    await handleFileUploadWithParams(files, activeTab, selectedFolder, profile?.id);
  };

  const addLinkWithParams = async (url: string, folderId: string | null, userId?: string) => {
    if (!userId) return;
    const { title, favicon_url } = await fetchMetadata(url);
    await supabase.from('content').insert({
      title, url, favicon_url,
      content_type: 'link',
      folder_id: folderId,
      created_by: userId,
      version: 1,
      view_count: 0
    });
    await loadData();
  };

  const addLink = async (url: string) => {
    await addLinkWithParams(url, selectedFolder, profile?.id);
  };

  const addVideoUrlWithParams = async (url: string, folderId: string | null, userId?: string) => {
    if (!userId) return;
    let title = url;
    try { title = new URL(url).hostname + ' Video'; } catch {}
    await supabase.from('content').insert({
      title, url,
      content_type: 'video',
      folder_id: folderId,
      created_by: userId,
      version: 1,
      view_count: 0
    });
    await loadData();
  };

  const addVideoUrl = async (url: string) => {
    await addVideoUrlWithParams(url, selectedFolder, profile?.id);
  };

  // CRUD operations
  async function toggleFavorite(id: string) {
    if (favorites.includes(id)) {
      await supabase.from('content_favorites').delete().eq('content_id', id).eq('user_id', profile?.id);
      setFavorites(f => f.filter(x => x !== id));
    } else {
      await supabase.from('content_favorites').insert({ content_id: id, user_id: profile?.id });
      setFavorites(f => [...f, id]);
    }
    loadData();
  }

  async function saveFolder() {
    if (!profile?.id || !folderName.trim()) return;
    if (editingFolder) {
      await supabase.from('content_folders').update({ name: folderName }).eq('id', editingFolder.id);
    } else {
      await supabase.from('content_folders').insert({
        name: folderName,
        parent_id: parentFolderId,
        content_type: activeTab,
        user_id: profile.id
      });
    }
    closeFolderModal();
    loadData();
  }

  async function deleteFolder(id: string) {
    if (!confirm('Delete this folder?')) return;
    await supabase.from('content_folders').delete().eq('id', id);
    if (selectedFolder === id) setSelectedFolder(null);
    loadData();
  }

  async function saveContent() {
    if (!profile?.id || !formData.title.trim()) return;
    
    if (editingContent) {
      await supabase.from('content').update({
        title: formData.title,
        description: formData.description,
        url: formData.url,
        folder_id: formData.folder_id || null,
        category: formData.category || null
      }).eq('id', editingContent.id);
    } else {
      let favicon_url = undefined;
      if (activeTab === 'link' && formData.url) {
        const meta = await fetchMetadata(formData.url);
        favicon_url = meta.favicon_url;
      }
      await supabase.from('content').insert({
        title: formData.title,
        description: formData.description,
        url: formData.url,
        favicon_url,
        content_type: activeTab,
        folder_id: formData.folder_id || null,
        category: formData.category || null,
        created_by: profile.id,
        version: 1,
        view_count: 0
      });
    }
    await loadData();
    closeContentModal();
  }

  async function deleteContent(id: string) {
    if (!confirm('Delete this content?')) return;
    const item = content.find(c => c.id === id);
    if (item?.file_path) {
      await supabase.storage.from('content-files').remove([item.file_path]);
    }
    await supabase.from('content').delete().eq('id', id);
    loadData();
  }

  async function moveContent(contentId: string, folderId: string | null) {
    await supabase.from('content').update({ folder_id: folderId }).eq('id', contentId);
    setShowMoveModal(false);
    setMovingContent(null);
    loadData();
  }

  function openContent(item: ContentItem) {
    supabase.from('content').update({ view_count: item.view_count + 1 }).eq('id', item.id);
    if (item.url) window.open(item.url, '_blank');
  }

  // Modal helpers
  function closeFolderModal() {
    setShowFolderModal(false);
    setFolderName('');
    setParentFolderId(null);
    setEditingFolder(null);
  }

  function closeContentModal() {
    setShowContentModal(false);
    setFormData({ title: '', description: '', url: '', folder_id: '', category: '' });
    setEditingContent(null);
  }

  // Filtering
  const tabFolders = folders.filter(f => f.content_type === activeTab);
  const rootFolders = tabFolders.filter(f => !f.parent_id);
  const getSubfolders = (parentId: string) => tabFolders.filter(f => f.parent_id === parentId);
  
  const getFolderPath = (folderId?: string): string => {
    if (!folderId) return 'Uncategorized';
    const folder = folders.find(f => f.id === folderId);
    if (!folder) return 'Uncategorized';
    if (folder.parent_id) {
      const parent = folders.find(f => f.id === folder.parent_id);
      return parent ? `${parent.name} / ${folder.name}` : folder.name;
    }
    return folder.name;
  };

  const filteredContent = content.filter(item => {
    if (item.content_type !== activeTab) return false;
    if (showFavorites && !item.is_favorited) return false;
    if (selectedFolder && item.folder_id !== selectedFolder) return false;
    if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return item.title.toLowerCase().includes(q) || 
             item.description?.toLowerCase().includes(q) ||
             getFolderPath(item.folder_id).toLowerCase().includes(q);
    }
    return true;
  });

  const typeIcons: Record<string, typeof FileText> = { document: FileText, link: LinkIcon };
  const tabLabels: Record<ContentTab, string> = { document: 'Documents', link: 'Links' };
  const dropHints: Record<ContentTab, string> = {
    document: 'Drop PDF, Word, Excel, or PowerPoint files here',
    link: 'Drop or paste URLs here'
  };

  if (loading) return <div className="animate-pulse"><div className="h-8 bg-neutral-200 rounded w-32"></div></div>;

  return (
    <div className="space-y-6" onPaste={handlePaste}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-neutral-900">Content Library</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => { setShowFolderModal(true); setEditingFolder(null); }} 
            className="flex items-center gap-2 px-4 py-2.5 bg-neutral-100 text-neutral-700 rounded-xl hover:bg-neutral-200">
            <FolderPlus className="w-4 h-4" /> New Folder
          </button>
          <button onClick={() => { setShowContentModal(true); setEditingContent(null); setFormData({ title: '', description: '', url: '', folder_id: selectedFolder || '', category: '' }); }} 
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600">
            <Plus className="w-4 h-4" /> Add {activeTab === 'document' ? 'Document' : 'Link'}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-neutral-100 p-1 rounded-xl w-fit">
        {(['document', 'link'] as ContentTab[]).map(tab => {
          const Icon = typeIcons[tab];
          return (
            <button
              key={tab}
              onClick={() => { setActiveTab(tab); setSelectedFolder(null); setShowFavorites(false); }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab ? 'bg-white text-primary-600 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tabLabels[tab]}
            </button>
          );
        })}
      </div>

      {/* Drop Zone */}
      <div
        ref={dropZoneRef}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => activeTab !== 'link' && fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all cursor-pointer ${
          isDragging ? 'border-primary-500 bg-primary-50' : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300'
        }`}
      >
        {uploading ? (
          <div className="flex items-center justify-center gap-2">
            <div className="w-5 h-5 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-primary-600">Uploading...</span>
          </div>
        ) : (
          <>
            <Upload className={`w-8 h-8 mx-auto mb-2 ${isDragging ? 'text-primary-500' : 'text-neutral-400'}`} />
            <p className={`text-sm ${isDragging ? 'text-primary-600' : 'text-neutral-500'}`}>
              {isDragging ? 'Drop here' : dropHints[activeTab]}
            </p>
          </>
        )}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={activeTab === 'document' ? '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt' : ''}
        className="hidden"
        onChange={(e) => e.target.files && handleFileUpload(Array.from(e.target.files))}
      />

      {/* Search and filters - No grid/list toggle */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <input
            type="text"
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-neutral-200 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20"
          />
        </div>
        <button
          onClick={() => setShowFavorites(!showFavorites)}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl ${showFavorites ? 'bg-amber-100 text-amber-700' : 'bg-neutral-100 text-neutral-600'}`}
        >
          <Star className="w-4 h-4" fill={showFavorites ? 'currentColor' : 'none'} /> Favorites
        </button>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-4 py-2.5 rounded-xl border border-neutral-200 bg-white"
        >
          <option value="all">All Categories</option>
          {categories.map(cat => (
            <option key={cat.id} value={cat.name}>{cat.name}</option>
          ))}
        </select>
      </div>

      <div className="flex gap-6">
        {/* Folder Sidebar */}
        <div className="w-56 shrink-0 hidden lg:block">
          <div className="bg-white rounded-2xl border border-neutral-100 p-4">
            <h3 className="font-medium text-neutral-900 mb-3">Folders</h3>
            <div className="space-y-1">
              <button
                onClick={() => setSelectedFolder(null)}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left ${!selectedFolder ? 'bg-primary-50 text-primary-600' : 'hover:bg-neutral-50 text-neutral-600'}`}
              >
                <Folder className="w-4 h-4" /> All {tabLabels[activeTab]}
              </button>
              {rootFolders.map(folder => (
                <div key={folder.id}>
                  <div className="flex items-center group">
                    <button
                      onClick={() => setSelectedFolder(folder.id)}
                      className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left ${selectedFolder === folder.id ? 'bg-primary-50 text-primary-600' : 'hover:bg-neutral-50 text-neutral-600'}`}
                    >
                      {selectedFolder === folder.id ? <FolderOpen className="w-4 h-4" /> : <Folder className="w-4 h-4" />}
                      <span className="truncate">{folder.name}</span>
                    </button>
                    <button onClick={() => { setEditingFolder(folder); setFolderName(folder.name); setShowFolderModal(true); }}
                      className="p-1 opacity-0 group-hover:opacity-100 text-neutral-400 hover:text-neutral-600">
                      <Edit2 className="w-3 h-3" />
                    </button>
                    <button onClick={() => deleteFolder(folder.id)}
                      className="p-1 opacity-0 group-hover:opacity-100 text-neutral-400 hover:text-red-500">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  {getSubfolders(folder.id).map(sub => (
                    <div key={sub.id} className="flex items-center group ml-4">
                      <button
                        onClick={() => setSelectedFolder(sub.id)}
                        className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left ${selectedFolder === sub.id ? 'bg-primary-50 text-primary-600' : 'hover:bg-neutral-50 text-neutral-600'}`}
                      >
                        <ChevronRight className="w-3 h-3" />
                        <span className="truncate">{sub.name}</span>
                      </button>
                      <button onClick={() => { setEditingFolder(sub); setFolderName(sub.name); setShowFolderModal(true); }}
                        className="p-1 opacity-0 group-hover:opacity-100 text-neutral-400 hover:text-neutral-600">
                        <Edit2 className="w-3 h-3" />
                      </button>
                      <button onClick={() => deleteFolder(sub.id)}
                        className="p-1 opacity-0 group-hover:opacity-100 text-neutral-400 hover:text-red-500">
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Content List Only */}
        <div className="flex-1">
          {filteredContent.length === 0 ? (
            <div className="text-center py-12 text-neutral-500">
              {activeTab === 'document' && <FileText className="w-12 h-12 mx-auto mb-3 text-neutral-300" />}
              {activeTab === 'link' && <LinkIcon className="w-12 h-12 mx-auto mb-3 text-neutral-300" />}
              {activeTab === 'link' && <LinkIcon className="w-12 h-12 mx-auto mb-3 text-neutral-300" />}
              <p>No {tabLabels[activeTab].toLowerCase()} found</p>
              <p className="text-sm mt-1">Add content or adjust filters</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-neutral-100 divide-y divide-neutral-100">
              {filteredContent.map(item => {
                const Icon = typeIcons[item.content_type] || FileText;
                return (
                  <PreviewTooltip key={item.id} item={item}>
                    <div className="flex items-center gap-4 p-4 hover:bg-neutral-50 group">
                      <div className="w-10 h-10 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0">
                        {item.content_type === 'link' && item.favicon_url ? (
                          <img src={item.favicon_url} alt="" className="w-6 h-6" />
                        ) : (
                          <Icon className="w-5 h-5 text-neutral-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-neutral-900 truncate">{item.title}</h3>
                        <p className="text-xs text-neutral-400 truncate">{item.url || item.description || 'No description'}</p>
                      </div>
                      <span className="text-xs text-primary-500 hidden sm:block">{getFolderPath(item.folder_id)}</span>
                      <button onClick={() => toggleFavorite(item.id)} className={`p-1 ${item.is_favorited ? 'text-amber-500' : 'text-neutral-300'}`}>
                        <Star className="w-4 h-4" fill={item.is_favorited ? 'currentColor' : 'none'} />
                      </button>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
                        {item.url && (
                          <button onClick={() => openContent(item)} className="p-1.5 text-neutral-400 hover:text-primary-500 rounded-lg">
                            <ExternalLink className="w-4 h-4" />
                          </button>
                        )}
                        <button onClick={() => { setEditingContent(item); setFormData({ title: item.title, description: item.description || '', url: item.url || '', folder_id: item.folder_id || '', category: item.category || '' }); setShowContentModal(true); }}
                          className="p-1.5 text-neutral-400 hover:text-neutral-600 rounded-lg">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => { setMovingContent(item); setShowMoveModal(true); }}
                          className="p-1.5 text-neutral-400 hover:text-neutral-600 rounded-lg">
                          <Move className="w-4 h-4" />
                        </button>
                        {isAdmin && (
                          <button onClick={() => deleteContent(item.id)} className="p-1.5 text-neutral-400 hover:text-red-500 rounded-lg">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </PreviewTooltip>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Folder Modal */}
      {showFolderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">{editingFolder ? 'Edit Folder' : 'New Folder'}</h2>
              <button onClick={closeFolderModal} className="p-1 text-neutral-400 hover:text-neutral-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Folder Name</label>
                <input type="text" value={folderName} onChange={(e) => setFolderName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" placeholder="My Folder" />
              </div>
              {!editingFolder && (
                <div>
                  <label className="block text-sm font-medium mb-1">Parent Folder</label>
                  <select value={parentFolderId || ''} onChange={(e) => setParentFolderId(e.target.value || null)}
                    className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                    <option value="">None (Root)</option>
                    {rootFolders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-3 pt-4">
                <button onClick={closeFolderModal} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={saveFolder} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">{editingFolder ? 'Save' : 'Create'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Content Modal */}
      {showContentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
            <div className="flex items-center justify-between p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">{editingContent ? 'Edit' : 'Add'} {activeTab === 'document' ? 'Document' : 'Link'}</h2>
              <button onClick={closeContentModal} className="p-1 text-neutral-400 hover:text-neutral-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Title *</label>
                <input type="text" value={formData.title} onChange={(e) => setFormData(p => ({ ...p, title: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Description</label>
                <textarea value={formData.description} onChange={(e) => setFormData(p => ({ ...p, description: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 h-20" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">URL</label>
                <input type="url" value={formData.url} onChange={(e) => setFormData(p => ({ ...p, url: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" placeholder="https://..." />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Folder</label>
                <select value={formData.folder_id} onChange={(e) => setFormData(p => ({ ...p, folder_id: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                  <option value="">Uncategorized</option>
                  {tabFolders.map(f => <option key={f.id} value={f.id}>{f.parent_id ? `  -- ${f.name}` : f.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Category</label>
                <select value={formData.category} onChange={(e) => setFormData(p => ({ ...p, category: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                  <option value="">No Category</option>
                  {categories.map(cat => <option key={cat.id} value={cat.name}>{cat.name}</option>)}
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button onClick={closeContentModal} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={saveContent} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">{editingContent ? 'Save' : 'Add'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Move Modal */}
      {showMoveModal && movingContent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">Move Item</h2>
              <button onClick={() => { setShowMoveModal(false); setMovingContent(null); }} className="p-1 text-neutral-400 hover:text-neutral-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <p className="text-sm text-neutral-600 mb-4">Select destination for "{movingContent.title}"</p>
              <div className="space-y-1 max-h-60 overflow-y-auto">
                <button onClick={() => moveContent(movingContent.id, null)}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left hover:bg-neutral-50 ${!movingContent.folder_id ? 'bg-primary-50 text-primary-600' : ''}`}>
                  <Folder className="w-4 h-4" /> Uncategorized
                </button>
                {tabFolders.map(f => (
                  <button key={f.id} onClick={() => moveContent(movingContent.id, f.id)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left hover:bg-neutral-50 ${movingContent.folder_id === f.id ? 'bg-primary-50 text-primary-600' : ''} ${f.parent_id ? 'ml-4' : ''}`}>
                    {f.parent_id ? <ChevronRight className="w-3 h-3" /> : <Folder className="w-4 h-4" />}
                    {f.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div className="fixed bottom-4 right-4 bg-neutral-800 text-white px-4 py-2 rounded-lg shadow-lg z-50">{toast}</div>
      )}
    </div>
  );
}
