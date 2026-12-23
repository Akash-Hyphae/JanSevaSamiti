import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, MapPin, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ChaosLoader, EmptyStateBox } from '../components/Stickers.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { formatShortDate, isAdminRole } from '../utils/constants.js';

export function TripsPage() {
  const { user, settings } = useAuth();
  const isAdmin = isAdminRole(user?.role);

  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: '', destination: '', startDate: '', endDate: '', description: '' });
  const [cover, setCover] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = async () => {
    try {
      const res = await api.get('/trips');
      setTrips(res.data?.data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (cover) fd.append('cover', cover);
      await api.post('/trips', fd);
      toast.success('Trip album created.');
      setForm({ name: '', destination: '', startDate: '', endDate: '', description: '' });
      setCover(null);
      setShowCreate(false);
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await api.delete(`/trips/${confirmDelete._id}`);
      toast.success('Trip deleted.');
      setConfirmDelete(null);
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  if (loading) return <ChaosLoader label="Packing bags..." />;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-12">
      <header className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-marker text-sm text-[#FF8A00]">Budget Kam Tha, Memories Unlimited.</p>
          <h1 className="mt-1 font-display text-5xl tracking-wide glitch-text md:text-6xl">
            SIDE QUESTS COMPLETED
          </h1>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex w-fit items-center gap-2 border-2 border-black bg-[#FF8A00] px-4 py-2.5 text-xs font-bold uppercase text-[#111111] brutal-shadow"
          >
            <Plus className="h-4 w-4" />
            New Trip
          </button>
        )}
      </header>

      {isAdmin && showCreate && (
        <form onSubmit={handleCreate} className="mb-10 border-2 border-[#FF8A00] bg-[#1A1A1A] p-6 brutal-shadow-lime">
          <h2 className="font-display text-2xl text-[#FF8A00]">Create Trip Album</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase">Trip Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Goa Chaos 2025"
                className="w-full border-2 border-white/25 bg-[#111111] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase">Destination</label>
              <input
                required
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
                placeholder="e.g. Udaipur"
                className="w-full border-2 border-white/25 bg-[#111111] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase">Start Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full border-2 border-white/25 bg-[#111111] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase">End Date</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full border-2 border-white/25 bg-[#111111] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase">Cover Photo</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setCover(e.target.files?.[0] || null)}
                className="w-full border-2 border-white/25 bg-[#111111] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase">Description</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Short story of the trip..."
                className="w-full border-2 border-white/25 bg-[#111111] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="mt-4 flex gap-3">
            <button type="submit" disabled={saving} className="border-2 border-black bg-[#FF8A00] px-5 py-2 font-bold text-[#111111] brutal-shadow">
              {saving ? 'Saving...' : 'Save Trip'}
            </button>
            <button type="button" onClick={() => setShowCreate(false)} className="border-2 border-white/25 px-4 py-2 text-sm">
              Cancel
            </button>
          </div>
        </form>
      )}

      {trips.length === 0 ? (
        <EmptyStateBox
          title="NO TRIPS YET"
          message={settings?.emptyStates?.trips || 'Plans Bante Hain, Execute Nahi Hote. Zero trips uploaded.'}
        />
      ) : (
        <div className="grid gap-8 md:grid-cols-2">
          {trips.map((trip) => (
            <article key={trip._id} className="relative overflow-hidden border-2 border-[#F5F5F0] bg-[#1A1A1A] brutal-shadow-orange">
              <div className="absolute right-4 top-4 z-10 rotate-12 border-2 border-[#FF8A00] bg-[#111111]/90 px-3 py-1 font-display text-xs tracking-widest text-[#FF8A00]">
                {trip.stampText || trip.destination.toUpperCase()}
              </div>
              <Link to={`/trips/${trip._id}`} className="group block">
                <div className="aspect-[16/9] w-full overflow-hidden border-b-2 border-[#F5F5F0]/20 bg-[#111111]">
                  {trip.thumbnailUrl ? (
                    <img
                      src={trip.thumbnailUrl}
                      alt={trip.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-white/30">
                      <Compass className="h-12 w-12" />
                    </div>
                  )}
                </div>
                <div className="p-5">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FF8A00]">
                    <MapPin className="h-3.5 w-3.5" />
                    {trip.destination}
                  </div>
                  <h2 className="mt-1 font-display text-3xl text-[#F5F5F0] group-hover:text-[#CCFF00]">
                    {trip.name}
                  </h2>
                  {trip.description && <p className="mt-1 text-sm text-[#F5F5F0]/75">{trip.description}</p>}
                </div>
              </Link>
              <div className="flex items-center justify-between border-t border-white/10 px-5 py-3 text-xs text-[#F5F5F0]/60 tabular-nums">
                <span>
                  {trip.startDate ? formatShortDate(trip.startDate) : 'Date TBD'}
                  {trip.endDate ? ` – ${formatShortDate(trip.endDate)}` : ''}
                  {' · '}
                  {trip.mediaCount} item{trip.mediaCount === 1 ? '' : 's'}
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    aria-label={`Delete trip ${trip.name}`}
                    onClick={() => setConfirmDelete(trip)}
                    className="p-1 text-white/40 hover:text-[#FF4081]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="Delete Trip Album?"
        message={`This removes "${confirmDelete?.name}" and all its uploaded photos and videos.`}
        confirmLabel="Delete Trip"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
