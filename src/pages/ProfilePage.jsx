import { useState } from 'react';
import { Camera, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ACCENT_COLORS, getRoleLabel } from '../utils/constants.js';
import { Avatar } from '../components/Stickers.jsx';

export function ProfilePage() {
  const { user, setUser, settings } = useAuth();
  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    nickname: user?.nickname || '',
    bio: user?.bio || '',
    favouriteDialogue: user?.favouriteDialogue || '',
    currentMood: user?.currentMood || '',
    customStatus: user?.customStatus || '',
    birthday: user?.birthday ? user.birthday.slice(0, 10) : '',
    interestsText: (user?.interests || []).join(', '),
    accentColor: user?.accentColor || '#CCFF00',
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName,
        nickname: form.nickname,
        bio: form.bio,
        favouriteDialogue: form.favouriteDialogue,
        currentMood: form.currentMood,
        customStatus: form.customStatus,
        birthday: form.birthday || null,
        interests: form.interestsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 12),
        accentColor: form.accentColor,
      };
      const res = await api.patch('/users/me', payload);
      setUser(res.data?.data);
      toast.success('Player card updated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImage = async (kind, file) => {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post(`/users/me/${kind}`, fd);
      setUser(res.data?.data);
      toast.success(`Profile ${kind} updated.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
      {/* Player Card Header */}
      <div className="relative overflow-hidden border-2 border-[#F5F5F0] bg-[#1A1A1A] brutal-shadow-lime">
        <div
          className="relative h-44 w-full bg-[#111] bg-grid-paper"
          style={
            user?.coverUrl
              ? { backgroundImage: `url(${user.coverUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
              : undefined
          }
        >
          <label className="absolute right-3 top-3 inline-flex cursor-pointer items-center gap-1.5 border-2 border-black bg-[#F5F5F0] px-3 py-1.5 text-xs font-bold text-[#111]">
            <Camera className="h-3.5 w-3.5" />
            Cover
            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadImage('cover', e.target.files?.[0])} />
          </label>
        </div>

        <div className="flex flex-col gap-4 px-6 pb-6 sm:flex-row sm:items-end">
          <div className="relative -mt-12 w-fit">
            <Avatar user={{ ...user, accentColor: form.accentColor }} size="xl" />
            <label className="absolute -bottom-1 -right-1 flex h-8 w-8 cursor-pointer items-center justify-center border-2 border-black bg-[#CCFF00] text-[#111]" title="Change avatar">
              <Camera className="h-4 w-4" />
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadImage('avatar', e.target.files?.[0])} />
            </label>
          </div>
          <div className="flex-1">
            <span
              className="inline-block border-2 border-black px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#111]"
              style={{ backgroundColor: form.accentColor }}
            >
              {getRoleLabel(user?.role, settings)}
            </span>
            <h1 className="mt-1 font-display text-4xl tracking-wide">{user?.nickname}</h1>
            <p className="text-xs text-white/60">{user?.fullName} · {user?.email}</p>
          </div>
        </div>
      </div>

      {/* Edit Form */}
      <form onSubmit={handleSave} className="mt-8 border-2 border-white/25 bg-[#1A1A1A] p-6 brutal-shadow">
        <h2 className="font-display text-2xl tracking-wide text-[#CCFF00]">CUSTOMIZE CHARACTER CARD</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase">Full Name</label>
            <input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full border-2 border-white/20 bg-[#111] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase">Nickname</label>
            <input value={form.nickname} onChange={(e) => setForm({ ...form, nickname: e.target.value })} className="w-full border-2 border-white/20 bg-[#111] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase">Custom Status</label>
            <input value={form.customStatus} onChange={(e) => setForm({ ...form, customStatus: e.target.value })} placeholder="e.g. Busy doing nothing" className="w-full border-2 border-white/20 bg-[#111] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase">Current Mood</label>
            <input value={form.currentMood} onChange={(e) => setForm({ ...form, currentMood: e.target.value })} placeholder="e.g. Chaotic Good" className="w-full border-2 border-white/20 bg-[#111] px-3 py-2 text-sm" />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-bold uppercase">Favourite Dialogue</label>
            <input value={form.favouriteDialogue} onChange={(e) => setForm({ ...form, favouriteDialogue: e.target.value })} placeholder="Your iconic one-liner..." className="w-full border-2 border-white/20 bg-[#111] px-3 py-2 text-sm" />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-bold uppercase">Funny Bio</label>
            <textarea rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="w-full border-2 border-white/20 bg-[#111] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase">Birthday</label>
            <input type="date" value={form.birthday} onChange={(e) => setForm({ ...form, birthday: e.target.value })} className="w-full border-2 border-white/20 bg-[#111] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase">Interests (comma separated)</label>
            <input value={form.interestsText} onChange={(e) => setForm({ ...form, interestsText: e.target.value })} placeholder="Gaming, Chai, Cricket" className="w-full border-2 border-white/20 bg-[#111] px-3 py-2 text-sm" />
          </div>
          <div className="md:col-span-2">
            <label className="mb-2 block text-xs font-bold uppercase">Accent Colour</label>
            <div className="flex flex-wrap gap-2">
              {ACCENT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Select color ${c}`}
                  onClick={() => setForm({ ...form, accentColor: c })}
                  className={`h-9 w-9 border-2 ${form.accentColor === c ? 'border-white scale-110' : 'border-black'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>
        <button type="submit" disabled={saving} className="mt-6 inline-flex items-center gap-2 border-2 border-black bg-[#CCFF00] px-6 py-2.5 font-display text-lg tracking-wider text-[#111] brutal-shadow disabled:opacity-60">
          <Save className="h-4 w-4" />
          {saving ? 'SAVING...' : 'Save Character Card'}
        </button>
      </form>
    </div>
  );
}
