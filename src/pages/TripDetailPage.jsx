import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ChaosLoader, EmptyStateBox } from '../components/Stickers.jsx';
import { Lightbox } from '../components/Lightbox.jsx';
import { formatShortDate, isAdminRole } from '../utils/constants.js';

export function TripDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const isAdmin = isAdminRole(user?.role);

  const [trip, setTrip] = useState(null);
  const [media, setMedia] = useState([]);
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState([]);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/trips/${id}`);
      setTrip(res.data?.data?.trip || null);
      setMedia(res.data?.data?.media || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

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
      await api.post(`/trips/${id}/media`, fd);
      toast.success('Memory Saved Forever.');
      setFiles([]);
      setCaption('');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMedia = async (mediaId) => {
    try {
      await api.delete(`/trips/media/${mediaId}`);
      toast.success('Deleted.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  if (loading) return <ChaosLoader />;
  if (!trip) return <EmptyStateBox title="404" message="Trip not found." />;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <Link to="/trips" className="mb-4 inline-flex items-center gap-2 text-xs font-bold uppercase text-[#FF8A00] hover:underline">
        <ArrowLeft className="h-4 w-4" />
        All Side Quests
      </Link>

      <header className="mb-8 border-2 border-[#FF8A00] bg-[#1A1A1A] p-6 brutal-shadow">
        <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[#FF8A00]">
          <MapPin className="h-3.5 w-3.5" />
          {trip.destination}
        </p>
        <h1 className="mt-1 font-display text-4xl md:text-5xl">{trip.name}</h1>
        {trip.description && <p className="mt-2 text-sm text-[#F5F5F0]/80">{trip.description}</p>}
        <p className="mt-2 text-xs text-[#F5F5F0]/55 tabular-nums">
          {trip.startDate ? formatShortDate(trip.startDate) : 'Date TBD'}
          {trip.endDate ? ` – ${formatShortDate(trip.endDate)}` : ''}
          {' · '}
          {media.length} file{media.length === 1 ? '' : 's'}
        </p>
      </header>

      {isAdmin && (
        <form onSubmit={handleUpload} className="mb-8 flex flex-col gap-3 border-2 border-[#FF8A00]/60 bg-[#1A1A1A] p-4 md:flex-row md:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-bold uppercase">Trip Photos / Videos</label>
            <input
              type="file"
              multiple
              accept="image/*,video/*"
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
              className="w-full border border-white/20 bg-[#111111] px-2.5 py-2 text-xs"
            />
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-xs font-bold uppercase">Caption</label>
            <input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Moment caption..."
              className="w-full border border-white/20 bg-[#111111] px-3 py-2 text-xs"
            />
          </div>
          <button type="submit" disabled={uploading || !files.length} className="inline-flex items-center justify-center gap-2 border-2 border-black bg-[#FF8A00] px-5 py-2 text-xs font-bold uppercase text-[#111111] brutal-shadow disabled:opacity-50">
            <Upload className="h-4 w-4" />
            {uploading ? 'Uploading...' : `Upload (${files.length})`}
          </button>
        </form>
      )}

      {media.length === 0 ? (
        <EmptyStateBox title="EMPTY TRIP" message="No photos uploaded from this side quest yet." />
      ) : (
        <div className="columns-1 gap-5 space-y-5 sm:columns-2 lg:columns-3">
          {media.map((item, idx) => (
            <figure key={item._id} className="break-inside-avoid border-2 border-white/20 bg-[#1A1A1A] p-2">
              <button type="button" onClick={() => setLightboxIdx(idx)} className="block w-full overflow-hidden bg-black">
                {item.resourceType === 'video' ? (
                  <video src={item.url} poster={item.thumbnailUrl} muted playsInline className="w-full object-cover" />
                ) : (
                  <img src={item.thumbnailUrl || item.url} alt={item.caption || trip.name} loading="lazy" referrerPolicy="no-referrer" className="w-full object-cover" />
                )}
              </button>
              <figcaption className="flex items-center justify-between gap-2 pt-2">
                <span className="font-marker text-sm">{item.caption || formatShortDate(item.createdAt)}</span>
                {isAdmin && (
                  <button type="button" aria-label="Delete trip media" onClick={() => handleDeleteMedia(item._id)} className="p-1 text-white/40 hover:text-[#FF4081]">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {lightboxIdx !== null && (
        <Lightbox items={media} index={lightboxIdx} allowDownload={trip.allowDownloads !== false} onClose={() => setLightboxIdx(null)} onNavigate={setLightboxIdx} />
      )}
    </div>
  );
}
