import { useCallback, useEffect, useState } from 'react';
import { FolderPlus, Lock, ShieldAlert, Trash2, Upload, Unlock } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ChaosLoader, EmptyStateBox } from '../components/Stickers.jsx';
import { Lightbox } from '../components/Lightbox.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';

export function VaultPage() {
  const { settings, vaultUnlocked, unlockVault, lockVault } = useAuth();
  const [password, setPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  const [folders, setFolders] = useState([]);
  const [activeFolder, setActiveFolder] = useState(null);
  const [media, setMedia] = useState([]);
  const [loading, setLoading] = useState(false);
  const [newFolder, setNewFolder] = useState({ title: '', description: '', classificationLevel: 'TOP SECRET' });
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [files, setFiles] = useState([]);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const needsReentry = settings?.requireVaultPasswordReentry !== false;

  const loadFolders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/vault/folders');
      setFolders(res.data?.data || []);
    } catch (err) {
      if (err?.response?.status === 423) {
        lockVault();
      } else {
        toast.error(getApiErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  }, [lockVault]);

  const loadFolderDetail = useCallback(async (folderId) => {
    try {
      const res = await api.get(`/vault/folders/${folderId}`);
      setActiveFolder(res.data?.data?.folder || null);
      setMedia(res.data?.data?.media || []);
    } catch (err) {
      if (err?.response?.status === 423) lockVault();
      else toast.error(getApiErrorMessage(err));
    }
  }, [lockVault]);

  useEffect(() => {
    if (vaultUnlocked || !needsReentry) {
      loadFolders();
    }
  }, [vaultUnlocked, needsReentry, loadFolders]);

  const handleUnlock = async (e) => {
    e.preventDefault();
    setUnlockError('');
    setUnlocking(true);
    try {
      await unlockVault(password);
      setPassword('');
      toast.success('Vault clearance granted.');
    } catch (err) {
      setUnlockError(getApiErrorMessage(err));
    } finally {
      setUnlocking(false);
    }
  };

  const handleCreateFolder = async (e) => {
    e.preventDefault();
    try {
      await api.post('/vault/folders', newFolder);
      setNewFolder({ title: '', description: '', classificationLevel: 'TOP SECRET' });
      setShowNewFolder(false);
      toast.success('Classified folder created.');
      await loadFolders();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!activeFolder || !files.length) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('caption', caption.trim());
      files.forEach((f) => fd.append('files', f));
      await api.post(`/vault/folders/${activeFolder._id}/media`, fd);
      setFiles([]);
      setCaption('');
      toast.success('Evidence locked inside vault.');
      await loadFolderDetail(activeFolder._id);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    try {
      if (confirmDelete.type === 'folder') {
        await api.delete(`/vault/folders/${confirmDelete.item._id}`);
        if (activeFolder?._id === confirmDelete.item._id) {
          setActiveFolder(null);
          setMedia([]);
        }
        await loadFolders();
      } else {
        await api.delete(`/vault/media/${confirmDelete.item._id}`);
        await loadFolderDetail(activeFolder._id);
      }
      toast.success('Shredded permanently.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setConfirmDelete(null);
    }
  };

  if (needsReentry && !vaultUnlocked) {
    return (
      <div className="flex min-h-[85vh] items-center justify-center vault-scanlines p-4">
        <div className="w-full max-w-md border-2 border-red-500 bg-[#0d0d0d] p-8 brutal-shadow-red">
          <div className="mb-4 inline-flex items-center gap-2 border border-red-500 bg-red-950/60 px-3 py-1 text-xs font-bold uppercase tracking-widest text-red-400">
            <ShieldAlert className="h-4 w-4" />
            Classified Archive
          </div>
          <h1 className="font-display text-4xl tracking-wider text-red-500 glitch-text">
            THE SECRET VAULT
          </h1>
          <p className="mt-2 font-marker text-sm text-[#F5F5F0]/75">
            Evidence That Must Never Leave This Group.
          </p>
          <form onSubmit={handleUnlock} className="mt-6 space-y-4">
            <div>
              <label htmlFor="vault-pw" className="mb-1 block text-xs font-bold uppercase tracking-wider text-red-300">
                Re-enter your password to unlock
              </label>
              <input
                id="vault-pw"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Administrator password"
                className="w-full border-2 border-red-500/50 bg-black px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
              />
            </div>
            {unlockError && (
              <p role="alert" className="border border-red-500 bg-red-950/50 p-2 text-xs text-red-300">
                {unlockError}
              </p>
            )}
            <button
              type="submit"
              disabled={unlocking}
              className="flex w-full items-center justify-center gap-2 border-2 border-black bg-red-600 py-3 font-display text-xl tracking-wider text-white hover:bg-red-500 disabled:opacity-60"
            >
              <Unlock className="h-5 w-5" />
              {unlocking ? 'VERIFYING...' : 'Unlock Vault'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen vault-scanlines px-4 py-8 md:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-col gap-4 border-b-2 border-red-500/50 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-red-400">
              Admin Only · Signed Short-Lived Access
            </p>
            <h1 className="mt-1 font-display text-5xl tracking-wider text-red-500 glitch-text">
              THE SECRET VAULT
            </h1>
            <p className="mt-1 font-marker text-sm text-[#F5F5F0]/70">
              Evidence That Must Never Leave This Group.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewFolder((v) => !v)}
              className="inline-flex items-center gap-2 border-2 border-black bg-red-600 px-4 py-2 text-xs font-bold uppercase text-white brutal-shadow"
            >
              <FolderPlus className="h-4 w-4" />
              New Folder
            </button>
            <button
              type="button"
              onClick={lockVault}
              className="inline-flex items-center gap-2 border-2 border-red-500/50 px-3 py-2 text-xs font-bold uppercase text-red-300 hover:bg-red-950/40"
            >
              <Lock className="h-4 w-4" />
              Lock
            </button>
          </div>
        </header>

        {showNewFolder && (
          <form onSubmit={handleCreateFolder} className="mb-8 border-2 border-red-500 bg-[#140a0a] p-5">
            <div className="grid gap-3 md:grid-cols-3">
              <input
                required
                value={newFolder.title}
                onChange={(e) => setNewFolder({ ...newFolder, title: e.target.value })}
                placeholder="Folder codename"
                className="border border-red-500/40 bg-black px-3 py-2 text-sm text-white"
              />
              <select
                value={newFolder.classificationLevel}
                onChange={(e) => setNewFolder({ ...newFolder, classificationLevel: e.target.value })}
                className="border border-red-500/40 bg-black px-3 py-2 text-sm text-red-300"
              >
                <option value="CONFIDENTIAL">CONFIDENTIAL</option>
                <option value="TOP SECRET">TOP SECRET</option>
                <option value="EYES ONLY">EYES ONLY</option>
              </select>
              <input
                value={newFolder.description}
                onChange={(e) => setNewFolder({ ...newFolder, description: e.target.value })}
                placeholder="Short description"
                className="border border-red-500/40 bg-black px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="mt-3 flex gap-2">
              <button type="submit" className="bg-red-600 px-4 py-2 text-xs font-bold uppercase text-white">Create</button>
              <button type="button" onClick={() => setShowNewFolder(false)} className="border border-white/20 px-4 py-2 text-xs">Cancel</button>
            </div>
          </form>
        )}

        {loading ? (
          <ChaosLoader label="Decrypting archive..." />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
            <aside className="space-y-3">
              {folders.length === 0 ? (
                <div className="border border-red-500/30 bg-black/60 p-4 text-xs text-red-200/70">
                  {settings?.emptyStates?.vault || 'Vault is clean. No classified evidence stored yet.'}
                </div>
              ) : (
                folders.map((f) => (
                  <div
                    key={f._id}
                    className={`border-2 p-3 transition-colors ${
                      activeFolder?._id === f._id
                        ? 'border-red-500 bg-red-950/35'
                        : 'border-red-500/25 bg-black/60 hover:border-red-500/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button type="button" onClick={() => loadFolderDetail(f._id)} className="flex-1 text-left">
                        <span className="font-mono text-[10px] tracking-widest text-red-400">
                          {f.classificationLevel}
                        </span>
                        <p className="font-display text-xl tracking-wide text-white">{f.title}</p>
                        <p className="text-[11px] text-white/55 tabular-nums">{f.mediaCount} file(s)</p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${f.title}`}
                        onClick={() => setConfirmDelete({ type: 'folder', item: f })}
                        className="p-1 text-white/35 hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </aside>

            <section>
              {!activeFolder ? (
                <EmptyStateBox title="SELECT FILE" message="Pick a classified folder to inspect its contents." />
              ) : (
                <div>
                  <form onSubmit={handleUpload} className="mb-6 flex flex-col gap-3 border-2 border-red-500/40 bg-black/70 p-4 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label className="mb-1 block text-xs font-bold uppercase text-red-300">Private Media</label>
                      <input type="file" multiple accept="image/*,video/*" onChange={(e) => setFiles(Array.from(e.target.files || []))} className="w-full text-xs text-white/75" />
                    </div>
                    <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Classified note..." className="flex-1 border border-red-500/30 bg-[#111] px-3 py-2 text-xs text-white" />
                    <button type="submit" disabled={uploading || !files.length} className="inline-flex items-center justify-center gap-1.5 bg-red-600 px-4 py-2 text-xs font-bold uppercase text-white disabled:opacity-50">
                      <Upload className="h-4 w-4" />
                      {uploading ? 'Encrypting...' : 'Upload'}
                    </button>
                  </form>

                  {media.length === 0 ? (
                    <EmptyStateBox title="CLEAN FOLDER" message="No classified evidence inside this folder yet." />
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {media.map((item, idx) => (
                        <figure key={item._id} className="border-2 border-red-500/40 bg-black p-2">
                          <button type="button" onClick={() => setLightboxIdx(idx)} className="block w-full overflow-hidden">
                            {item.resourceType === 'video' ? (
                              <video src={item.url} muted playsInline className="aspect-square w-full object-cover" />
                            ) : (
                              <img src={item.thumbnailUrl || item.url} alt={item.caption || 'Classified media'} referrerPolicy="no-referrer" className="aspect-square w-full object-cover" />
                            )}
                          </button>
                          <figcaption className="flex items-center justify-between gap-2 pt-2">
                            <span className="truncate text-xs text-red-200">{item.caption || 'Classified'}</span>
                            <button type="button" aria-label="Delete private media" onClick={() => setConfirmDelete({ type: 'media', item })} className="p-1 text-white/40 hover:text-red-500">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {lightboxIdx !== null && (
          <Lightbox items={media} index={lightboxIdx} allowDownload={false} onClose={() => setLightboxIdx(null)} onNavigate={setLightboxIdx} />
        )}

        <ConfirmModal
          open={Boolean(confirmDelete)}
          title="Shred Classified Data?"
          message="This permanently removes the encrypted asset from Cloudinary and MongoDB."
          confirmLabel="Shred Now"
          onConfirm={handleConfirmDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      </div>
    </div>
  );
}
