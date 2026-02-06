import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { 
  Plus, Folder, FolderOpen, Link as LinkIcon, Trash2, Edit2, 
  Search, MoreVertical, ChevronRight, ExternalLink, Grid, List,
  FolderPlus, X, Move, GripVertical
} from 'lucide-react';

interface LinkFolder {
  id: string;
  name: string;
  parent_id: string | null;
  user_id: string;
  created_at: string;
}

interface LinkItem {
  id: string;
  url: string;
  title: string | null;
  favicon_url: string | null;
  folder_id: string | null;
  user_id: string;
  created_at: string;
}

export default function Links() {
  const { profile } = useAuth();
  const [folders, setFolders] = useState<LinkFolder[]>([]);
  const [links, setLinks] = useState<LinkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isDragging, setIsDragging] = useState(false);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<LinkFolder | null>(null);
  const [editingLink, setEditingLink] = useState<LinkItem | null>(null);
  const [folderName, setFolderName] = useState('');
  const [parentFolderId, setParentFolderId] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkFolderId, setLinkFolderId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; item: LinkItem | null } | null>(null);
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [movingLink, setMovingLink] = useState<LinkItem | null>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);

  useEffect(() => { 
    if (profile?.id) loadData(); 
  }, [profile?.id]);

  useEffect(() => {
    const handleClickOutside = () => setContextMenu(null);
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  async function loadData() {
    try {
      const [foldersRes, linksRes] = await Promise.all([
        supabase.from('link_folders').select('*').order('name'),
        supabase.from('links').select('*').order('created_at', { ascending: false })
      ]);
      setFolders(foldersRes.data || []);
      setLinks(linksRes.data || []);
    } finally { 
      setLoading(false); 
    }
  }

  const fetchMetadata = async (url: string): Promise<{ title: string; favicon_url: string }> => {
    try {
      const res = await fetch('https://suagbtldabbgjshxvmbf.supabase.co/functions/v1/fetch-metadata', {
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

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (dropZoneRef.current && !dropZoneRef.current.contains(e.relatedTarget as Node)) {
      setIsDragging(false);
    }
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const text = e.dataTransfer.getData('text/plain') || e.dataTransfer.getData('text/uri-list');
    if (text && isValidUrl(text)) {
      await addLink(text, selectedFolder);
    }
  }, [selectedFolder, profile?.id]);

  const isValidUrl = (str: string): boolean => {
    try {
      new URL(str);
      return true;
    } catch { return false; }
  };

  const addLink = async (url: string, folderId: string | null = null) => {
    if (!profile?.id) return;
    const { title, favicon_url } = await fetchMetadata(url);
    
    await supabase.from('links').insert({
      url, title, favicon_url, folder_id: folderId, user_id: profile.id
    });
    loadData();
  };

  const handlePaste = useCallback(async (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData('text');
    if (isValidUrl(text)) {
      e.preventDefault();
      await addLink(text, selectedFolder);
    }
  }, [selectedFolder, profile?.id]);

  async function saveFolder() {
    if (!profile?.id || !folderName.trim()) return;
    if (editingFolder) {
      await supabase.from('link_folders').update({ name: folderName }).eq('id', editingFolder.id);
    } else {
      await supabase.from('link_folders').insert({
        name: folderName, parent_id: parentFolderId, user_id: profile.id
      });
    }
    setShowFolderModal(false);
    setFolderName('');
    setParentFolderId(null);
    setEditingFolder(null);
    loadData();
  }

  async function saveLink() {
    if (!profile?.id || !linkUrl.trim()) return;
    if (editingLink) {
      await supabase.from('links').update({ 
        url: linkUrl, title: linkTitle || null, folder_id: linkFolderId 
      }).eq('id', editingLink.id);
    } else {
      const metadata = await fetchMetadata(linkUrl);
      await supabase.from('links').insert({
        url: linkUrl, title: linkTitle || metadata.title, 
        favicon_url: metadata.favicon_url, folder_id: linkFolderId, user_id: profile.id
      });
    }
    setShowLinkModal(false);
    resetLinkForm();
    loadData();
  }

  function resetLinkForm() {
    setLinkUrl('');
    setLinkTitle('');
    setLinkFolderId(null);
    setEditingLink(null);
  }

  async function deleteFolder(id: string) {
    if (!confirm('Delete this folder and all its contents?')) return;
    await supabase.from('link_folders').delete().eq('id', id);
    if (selectedFolder === id) setSelectedFolder(null);
    loadData();
  }

  async function deleteLink(id: string) {
    await supabase.from('links').delete().eq('id', id);
    loadData();
  }

  async function moveLink(linkId: string, folderId: string | null) {
    await supabase.from('links').update({ folder_id: folderId }).eq('id', linkId);
    setShowMoveModal(false);
    setMovingLink(null);
    loadData();
  }

  const rootFolders = folders.filter(f => !f.parent_id);
  const getSubfolders = (parentId: string) => folders.filter(f => f.parent_id === parentId);
  
  const getFolderPath = (folderId: string | null): string => {
    if (!folderId) return 'Uncategorized';
    const folder = folders.find(f => f.id === folderId);
    if (!folder) return 'Uncategorized';
    if (folder.parent_id) {
      const parent = folders.find(f => f.id === folder.parent_id);
      return parent ? `${parent.name} / ${folder.name}` : folder.name;
    }
    return folder.name;
  };

  const filteredLinks = links.filter(link => {
    const matchesSearch = !searchQuery || 
      link.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      link.url.toLowerCase().includes(searchQuery.toLowerCase()) ||
      getFolderPath(link.folder_id).toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFolder = selectedFolder === null || link.folder_id === selectedFolder;
    return matchesSearch && matchesFolder;
  });

  if (loading) return <div className="animate-pulse"><div className="h-8 bg-neutral-200 rounded w-32"></div></div>;

  return (
    <div className="space-y-6" onPaste={handlePaste}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-neutral-900">Links</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => { setShowFolderModal(true); setEditingFolder(null); setFolderName(''); }} 
            className="flex items-center gap-2 px-4 py-2.5 bg-neutral-100 text-neutral-700 rounded-xl hover:bg-neutral-200">
            <FolderPlus className="w-4 h-4" /> New Folder
          </button>
          <button onClick={() => { setShowLinkModal(true); resetLinkForm(); setLinkFolderId(selectedFolder); }} 
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 text-white rounded-xl hover:bg-primary-600">
            <Plus className="w-4 h-4" /> Add Link
          </button>
        </div>
      </div>

      {/* Drop Zone */}
      <div
        ref={dropZoneRef}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all ${
          isDragging ? 'border-primary-500 bg-primary-50' : 'border-neutral-200 bg-neutral-50'
        }`}
      >
        <LinkIcon className={`w-8 h-8 mx-auto mb-2 ${isDragging ? 'text-primary-500' : 'text-neutral-400'}`} />
        <p className={`text-sm ${isDragging ? 'text-primary-600' : 'text-neutral-500'}`}>
          {isDragging ? 'Drop URL here' : 'Drag and drop URLs here, or paste from clipboard'}
        </p>
      </div>

      {/* Search and View Toggle */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <input
            type="text"
            placeholder="Search links by name or folder..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-neutral-200 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20"
          />
        </div>
        <div className="flex items-center gap-1 bg-neutral-100 rounded-xl p-1">
          <button onClick={() => setViewMode('grid')} 
            className={`p-2 rounded-lg ${viewMode === 'grid' ? 'bg-white shadow-sm' : ''}`}>
            <Grid className="w-4 h-4" />
          </button>
          <button onClick={() => setViewMode('list')} 
            className={`p-2 rounded-lg ${viewMode === 'list' ? 'bg-white shadow-sm' : ''}`}>
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex gap-6">
        {/* Folder Sidebar */}
        <div className="w-64 shrink-0 hidden lg:block">
          <div className="bg-white rounded-2xl border border-neutral-100 p-4">
            <h3 className="font-medium text-neutral-900 mb-3">Folders</h3>
            <div className="space-y-1">
              <button
                onClick={() => setSelectedFolder(null)}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left ${
                  selectedFolder === null ? 'bg-primary-50 text-primary-600' : 'hover:bg-neutral-50 text-neutral-600'
                }`}
              >
                <Folder className="w-4 h-4" /> All Links
              </button>
              {rootFolders.map(folder => (
                <div key={folder.id}>
                  <div className="flex items-center group">
                    <button
                      onClick={() => setSelectedFolder(folder.id)}
                      className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left ${
                        selectedFolder === folder.id ? 'bg-primary-50 text-primary-600' : 'hover:bg-neutral-50 text-neutral-600'
                      }`}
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
                        className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left ${
                          selectedFolder === sub.id ? 'bg-primary-50 text-primary-600' : 'hover:bg-neutral-50 text-neutral-600'
                        }`}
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

        {/* Links Grid/List */}
        <div className="flex-1">
          {filteredLinks.length === 0 ? (
            <div className="text-center py-12 text-neutral-500">
              <LinkIcon className="w-12 h-12 mx-auto mb-3 text-neutral-300" />
              <p>No links found</p>
              <p className="text-sm mt-1">Add your first link or adjust your filters</p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredLinks.map(link => (
                <div key={link.id} 
                  className="bg-white rounded-2xl border border-neutral-100 p-4 hover:shadow-md transition-shadow group">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0 overflow-hidden">
                      {link.favicon_url ? (
                        <img src={link.favicon_url} alt="" className="w-6 h-6" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                      ) : (
                        <LinkIcon className="w-5 h-5 text-neutral-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-neutral-900 truncate">{link.title || 'Untitled'}</h3>
                      <p className="text-xs text-neutral-400 truncate mt-0.5">{link.url}</p>
                      <p className="text-xs text-primary-500 mt-1">{getFolderPath(link.folder_id)}</p>
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <a href={link.url} target="_blank" rel="noopener noreferrer"
                        className="p-1.5 text-neutral-400 hover:text-primary-500 hover:bg-primary-50 rounded-lg">
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button onClick={() => { setEditingLink(link); setLinkUrl(link.url); setLinkTitle(link.title || ''); setLinkFolderId(link.folder_id); setShowLinkModal(true); }}
                        className="p-1.5 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 rounded-lg">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => { setMovingLink(link); setShowMoveModal(true); }}
                        className="p-1.5 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 rounded-lg">
                        <Move className="w-4 h-4" />
                      </button>
                      <button onClick={() => deleteLink(link.id)}
                        className="p-1.5 text-neutral-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-neutral-100 divide-y divide-neutral-100">
              {filteredLinks.map(link => (
                <div key={link.id} className="flex items-center gap-4 p-4 hover:bg-neutral-50 group">
                  <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0 overflow-hidden">
                    {link.favicon_url ? (
                      <img src={link.favicon_url} alt="" className="w-5 h-5" />
                    ) : (
                      <LinkIcon className="w-4 h-4 text-neutral-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-neutral-900 truncate">{link.title || 'Untitled'}</h3>
                    <p className="text-xs text-neutral-400 truncate">{link.url}</p>
                  </div>
                  <span className="text-xs text-primary-500 hidden sm:block">{getFolderPath(link.folder_id)}</span>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
                    <a href={link.url} target="_blank" rel="noopener noreferrer"
                      className="p-1.5 text-neutral-400 hover:text-primary-500 rounded-lg">
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    <button onClick={() => { setEditingLink(link); setLinkUrl(link.url); setLinkTitle(link.title || ''); setLinkFolderId(link.folder_id); setShowLinkModal(true); }}
                      className="p-1.5 text-neutral-400 hover:text-neutral-600 rounded-lg">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => { setMovingLink(link); setShowMoveModal(true); }}
                      className="p-1.5 text-neutral-400 hover:text-neutral-600 rounded-lg">
                      <Move className="w-4 h-4" />
                    </button>
                    <button onClick={() => deleteLink(link.id)}
                      className="p-1.5 text-neutral-400 hover:text-red-500 rounded-lg">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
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
              <button onClick={() => setShowFolderModal(false)} className="p-1 text-neutral-400 hover:text-neutral-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Folder Name</label>
                <input type="text" value={folderName} onChange={(e) => setFolderName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" placeholder="My Folder" />
              </div>
              {!editingFolder && (
                <div>
                  <label className="block text-sm font-medium mb-1">Parent Folder (optional)</label>
                  <select value={parentFolderId || ''} onChange={(e) => setParentFolderId(e.target.value || null)}
                    className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                    <option value="">None (Root)</option>
                    {rootFolders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-3 pt-4">
                <button onClick={() => setShowFolderModal(false)} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={saveFolder} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">
                  {editingFolder ? 'Save' : 'Create'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Link Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">{editingLink ? 'Edit Link' : 'Add Link'}</h2>
              <button onClick={() => { setShowLinkModal(false); resetLinkForm(); }} className="p-1 text-neutral-400 hover:text-neutral-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">URL *</label>
                <input type="url" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" placeholder="https://..." required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Title</label>
                <input type="text" value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200" placeholder="Link title (auto-detected if empty)" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Folder</label>
                <select value={linkFolderId || ''} onChange={(e) => setLinkFolderId(e.target.value || null)}
                  className="w-full px-4 py-2.5 rounded-xl border border-neutral-200">
                  <option value="">Uncategorized</option>
                  {folders.map(f => (
                    <option key={f.id} value={f.id}>
                      {f.parent_id ? `  -- ${f.name}` : f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button onClick={() => { setShowLinkModal(false); resetLinkForm(); }} className="px-4 py-2 text-neutral-600 hover:bg-neutral-100 rounded-xl">Cancel</button>
                <button onClick={saveLink} className="px-4 py-2 bg-primary-500 text-white rounded-xl hover:bg-primary-600">
                  {editingLink ? 'Save' : 'Add'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Move Modal */}
      {showMoveModal && movingLink && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between p-6 border-b border-neutral-100">
              <h2 className="text-lg font-semibold">Move Link</h2>
              <button onClick={() => { setShowMoveModal(false); setMovingLink(null); }} className="p-1 text-neutral-400 hover:text-neutral-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <p className="text-sm text-neutral-600 mb-4">Select destination folder for "{movingLink.title || movingLink.url}"</p>
              <div className="space-y-1 max-h-60 overflow-y-auto">
                <button onClick={() => moveLink(movingLink.id, null)}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left hover:bg-neutral-50 ${!movingLink.folder_id ? 'bg-primary-50 text-primary-600' : ''}`}>
                  <Folder className="w-4 h-4" /> Uncategorized
                </button>
                {folders.map(f => (
                  <button key={f.id} onClick={() => moveLink(movingLink.id, f.id)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left hover:bg-neutral-50 ${movingLink.folder_id === f.id ? 'bg-primary-50 text-primary-600' : ''} ${f.parent_id ? 'ml-4' : ''}`}>
                    {f.parent_id ? <ChevronRight className="w-3 h-3" /> : <Folder className="w-4 h-4" />}
                    {f.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
