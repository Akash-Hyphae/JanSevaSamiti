import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Search, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ChaosLoader, EmptyStateBox } from '../components/Stickers.jsx';
import { Lightbox } from '../components/Lightbox.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { formatShortDate, isAdminRole } from '../utils/constants.js';

export function GalleryFolderPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const isAdmin = isAdminRole(user?.role);

  const [folder, setFolder] = useState(null);
  const [media, setMedia] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [uploading, setUploading] = useState(false);
  const [caption, setCaption] = useState('');
  const [files, setFiles] = useState([]);
  const [lightboxIdx, setLightboxIdx] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/gallery/folders/${id}`, { params: { search, sort } });
      setFolder(res.data?.data?.folder || null);
      setMedia(res.data?.data?.media || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, search, sort]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!files.length) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('caption', caption.trim());
      files.forEach((f) => fd.append('files', f));
      await api.post(`/gallery/folders/${id}/media`, fd);
      toast.success('Kaand Successfully Uploaded.');
      setCaption('');
      setFiles([]);
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await api.delete(`/gallery/media/${confirmDelete._id}`);
      toast.success('Deleted from album.');
      setConfirmDelete(null);
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  if (loading) return <ChaosLoader />;
  if (!folder) return <EmptyStateBox title="404" message="Folder not found." />;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <Link
        to="/gallery"
        className="mb-4 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#CCFF00] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Archive
      </Link>

      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-4xl tracking-wide md:text-5xl">{folder.title}</h1>
          {folder.description && <p className="mt-1 text-sm text-[#F5F5F0]/75">{folder.description}</p>}
          <p className="mt-1 text-xs text-[#F5F5F0]/55 tabular-nums">
            {media.length} file{media.length === 1 ? '' : 's'} · Created {formatShortDate(folder.createdAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search captions..."
              className="border-2 border-white/20 bg-[#1A1A1A] py-2 pl-9 pr-3 text-xs focus:border-[#CCFF00] focus:outline-none"
            />
          </div>
          <select
            aria-label="Sort media"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="border-2 border-white/20 bg-[#1A1A1A] px-3 py-2 text-xs focus:border-[#CCFF00] focus:outline-none"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="order">Custom Order</option>
          </select>
        </div>
      </div>

      {isAdmin && (
        <form onSubmit={handleUpload} className="mb-8 flex flex-col gap-3 border-2 border-[#CCFF00]/60 bg-[#1A1A1A] p-4 md:flex-row md:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-bold uppercase">Select Photos / Videos</label>
            <input
              type="file"
              multiple
              accept="image/*,video/*"
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
              className="w-full border border-white/20 bg-[#111111] px-2.5 py-2 text-xs"
            />
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-xs font-bold uppercase">Caption (Optional)</label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add context..."
              className="w-full border border-white/20 bg-[#111111] px-3 py-2 text-xs focus:border-[#CCFF00] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={uploading || !files.length}
            className="inline-flex items-center justify-center gap-2 border-2 border-black bg-[#CCFF00] px-5 py-2 text-xs font-bold uppercase text-[#111111] brutal-shadow disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {uploading ? 'Uploading...' : `Upload (${files.length})`}
          </button>
        </form>
      )}

      {media.length === 0 ? (
        <EmptyStateBox title="EMPTY CHAPTER" message="No photos or videos in this folder yet." />
      ) : (
        <div className="columns-1 gap-5 space-y-5 sm:columns-2 lg:columns-3">
          {media.map((item, idx) => {
            const isVideo = item.resourceType === 'video';
            return (
              <figure key={item._id} className="group relative break-inside-avoid border-2 border-white/20 bg-[#1A1A1A] p-2">
                <button
                  type="button"
                  onClick={() => setLightboxIdx(idx)}
                  className="block w-full overflow-hidden bg-black"
                >
                  {isVideo ? (
                    <video
                      src={item.url}
                      poster={item.thumbnailUrl}
                      muted
                      playsInline
                      className="w-full object-cover"
                    />
                  ) : (
                    <img
                      src={item.thumbnailUrl || item.url}
                      alt={item.caption || item.originalName || 'Gallery memory'}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  )}
                </button>
                <figcaption className="flex items-start justify-between gap-2 px-1 pt-2">
                  <div className="min-w-0">
                    {item.caption && <p className="font-marker text-sm text-[#F5F5F0]">{item.caption}</p>}
                    <p className="text-[11px] text-[#F5F5F0]/50">
                      {formatShortDate(item.createdAt)}
                      {isVideo ? ' · Video' : ''}
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      aria-label="Delete media"
                      onClick={() => setConfirmDelete(item)}
                      className="p-1 text-white/40 hover:text-[#FF4081]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}

      {lightboxIdx !== null && (
        <Lightbox
          items={media}
          index={lightboxIdx}
          allowDownload={folder.allowDownloads !== false}
          onClose={() => setLightboxIdx(null)}
          onNavigate={setLightboxIdx}
        />
      )}

      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="Delete Media?"
        message="This permanently removes the file from MongoDB and Cloudinary."
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
