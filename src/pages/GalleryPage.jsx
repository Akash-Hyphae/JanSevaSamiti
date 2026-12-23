import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderPlus, FolderOpen, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ChaosLoader, EmptyStateBox, TapeStrip } from '../components/Stickers.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { formatShortDate, isAdminRole } from '../utils/constants.js';

export function GalleryPage() {
  const { user, settings } = useAuth();
  const isAdmin = isAdminRole(user?.role);

  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [cover, setCover] = useState(null);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const loadFolders = async () => {
    try {
      const res = await api.get('/gallery/folders');
      setFolders(res.data?.data || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFolders();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('description', description.trim());
      if (cover) fd.append('cover', cover);
      await api.post('/gallery/folders', fd);
      toast.success('Gallery folder created.');
      setTitle('');
      setDescription('');
      setCover(null);
      setShowCreate(false);
      await loadFolders();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await api.delete(`/gallery/folders/${confirmDelete._id}`);
      toast.success('Folder deleted.');
      setConfirmDelete(null);
      await loadFolders();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  if (loading) return <ChaosLoader label="Opening the lore archive..." />;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-12">
      <header className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-marker text-sm text-[#A855F7]">Every folder is a chapter.</p>
          <h1 className="mt-1 font-display text-5xl tracking-wide glitch-text md:text-6xl">
            THE LORE ARCHIVE
          </h1>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex w-fit items-center gap-2 border-2 border-black bg-[#CCFF00] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#111111] brutal-shadow hover:-translate-y-0.5 transition-transform"
          >
            <FolderPlus className="h-4 w-4" />
            New Folder
          </button>
        )}
      </header>

      {isAdmin && showCreate && (
        <form onSubmit={handleCreate} className="mb-10 border-2 border-[#CCFF00] bg-[#1A1A1A] p-6 brutal-shadow-purple">
          <h2 className="font-display text-2xl text-[#CCFF00]">Create Gallery Folder</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase">Folder Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. School Days, Birthday Kaand"
                className="w-full border-2 border-white/25 bg-[#111111] px-3 py-2.5 text-sm focus:border-[#CCFF00] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase">Cover Photo (Optional)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setCover(e.target.files?.[0] || null)}
                className="w-full border-2 border-white/25 bg-[#111111] px-3 py-2 text-xs text-white/75"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-bold uppercase">Description (Optional)</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Context for future generations..."
                className="w-full border-2 border-white/25 bg-[#111111] px-3 py-2 text-sm focus:border-[#CCFF00] focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-4 flex gap-3">
            <button
              type="submit"
              disabled={creating}
              className="border-2 border-black bg-[#CCFF00] px-5 py-2 font-bold text-[#111111] brutal-shadow disabled:opacity-60"
            >
              {creating ? 'Creating...' : 'Create Folder'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="border-2 border-white/25 px-4 py-2 text-sm hover:border-white"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <div role="alert" className="mb-6 border-2 border-[#FF4081] bg-[#FF4081]/15 p-4 text-sm text-[#FF99BA]">
          {error}
        </div>
      )}

      {folders.length === 0 ? (
        <EmptyStateBox
          title="NO FOLDERS YET"
          message={settings?.emptyStates?.gallery || 'No folders yet. Someone drop the school kaand pics.'}
        />
      ) : (
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {folders.map((folder, idx) => (
            <motion.article
              key={folder._id}
              whileHover={{ y: -5, rotate: idx % 2 === 0 ? -1 : 1 }}
              className="relative flex flex-col border-2 border-[#F5F5F0] bg-[#1A1A1A] p-4 brutal-shadow-lime"
            >
              <TapeStrip
                color={idx % 2 === 0 ? '#A855F7' : '#FF8A00'}
                className="absolute -top-3 left-6"
              />
              <Link to={`/gallery/${folder._id}`} className="group block">
                <div className="relative aspect-[4/3] w-full overflow-hidden border-2 border-black bg-[#111111]">
                  {folder.thumbnailUrl ? (
                    <img
                      src={folder.thumbnailUrl}
                      alt={folder.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#F5F5F0]/40">
                      <FolderOpen className="h-10 w-10" />
                      <span className="font-marker text-xs">Empty Album</span>
                    </div>
                  )}
                </div>
                <h2 className="mt-4 font-display text-2xl tracking-wide text-[#F5F5F0] group-hover:text-[#CCFF00]">
                  {folder.title}
                </h2>
                {folder.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-[#F5F5F0]/70">{folder.description}</p>
                )}
              </Link>

              <div className="mt-auto flex items-center justify-between pt-4 text-xs text-[#F5F5F0]/60">
                <span className="tabular-nums">
                  {folder.mediaCount} item{folder.mediaCount === 1 ? '' : 's'} · {formatShortDate(folder.createdAt)}
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    aria-label={`Delete folder ${folder.title}`}
                    onClick={() => setConfirmDelete(folder)}
                    className="p-1 text-[#F5F5F0]/50 hover:text-[#FF4081]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </motion.article>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="Delete Folder?"
        message={`This permanently deletes "${confirmDelete?.title}" and every photo/video inside it.`}
        confirmLabel="Delete Forever"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
