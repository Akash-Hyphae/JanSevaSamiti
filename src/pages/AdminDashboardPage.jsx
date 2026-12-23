import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Reorder } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Camera,
  Compass,
  GripVertical,
  Home,
  Lock,
  MessageSquare,
  Newspaper,
  Palette,
  Save,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ChaosLoader } from '../components/Stickers.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { formatShortDate, isSuperAdminRole } from '../utils/constants.js';

export function AdminDashboardPage() {
  const { user, settings, refreshSettings } = useAuth();
  const isSuper = isSuperAdminRole(user?.role);
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  // Homepage Manager state
  const [memories, setMemories] = useState([]);
  const [memForm, setMemForm] = useState({ caption: '', note: '', sticker: '', tapeColor: '#CCFF00', rotation: 0, published: true, visibility: 'members' });
  const [memFile, setMemFile] = useState(null);

  // Members (Super Admin)
  const [users, setUsers] = useState([]);
  const [newUser, setNewUser] = useState({ fullName: '', nickname: '', email: '', password: '', role: 'MEMBER', accentColor: '#A855F7' });
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  // Posts & Polls
  const [posts, setPosts] = useState([]);
  const [polls, setPolls] = useState([]);

  // Logs & Settings
  const [logs, setLogs] = useState([]);
  const [settingsDraft, setSettingsDraft] = useState(settings);
  const [confirmAction, setConfirmAction] = useState(null);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  const loadTabData = useCallback(async () => {
    setLoading(true);
    try {
      const ovRes = await api.get('/admin/overview');
      setOverview(ovRes.data?.data || null);

      if (activeTab === 'home') {
        const res = await api.get('/home/admin/all');
        setMemories(res.data?.data || []);
      } else if (activeTab === 'members' && isSuper) {
        const res = await api.get('/admin/users');
        setUsers(res.data?.data || []);
      } else if (activeTab === 'posts') {
        const [p1, p2] = await Promise.all([
          api.get('/posts', { params: { visibility: 'members', limit: 40 } }),
          api.get('/posts', { params: { visibility: 'admins', limit: 40 } }),
        ]);
        setPosts([...(p1.data?.data || []), ...(p2.data?.data || [])]);
      } else if (activeTab === 'polls') {
        const res = await api.get('/polls');
        setPolls(res.data?.data || []);
      } else if (activeTab === 'logs' && isSuper) {
        const res = await api.get('/activity-logs');
        setLogs(res.data?.data || []);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeTab, isSuper]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const tabs = [
    { id: 'home', label: 'Homepage', icon: Home },
    { id: 'gallery', label: 'Gallery', icon: Camera },
    { id: 'trips', label: 'Trips', icon: Compass },
    { id: 'vault', label: 'Vault', icon: Lock },
    { id: 'posts', label: 'Posts', icon: Newspaper },
    { id: 'polls', label: 'Polls', icon: BarChart3 },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    ...(isSuper ? [{ id: 'members', label: 'Members', icon: Users }] : []),
    { id: 'branding', label: 'Customize', icon: Palette },
    ...(isSuper ? [{ id: 'logs', label: 'Audit Logs', icon: Activity }] : []),
  ];

  const handleUploadMemory = async (e) => {
    e.preventDefault();
    if (!memFile) return toast.error('Select a photograph first.');
    try {
      const fd = new FormData();
      fd.append('file', memFile);
      Object.entries(memForm).forEach(([k, v]) => fd.append(k, String(v)));
      await api.post('/home', fd);
      toast.success('Memory added to wall.');
      setMemFile(null);
      setMemForm({ caption: '', note: '', sticker: '', tapeColor: '#CCFF00', rotation: 0, published: true, visibility: 'members' });
      await loadTabData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleSaveOrder = async (nextList) => {
    setMemories(nextList);
    try {
      await api.patch('/home/reorder', { orderedIds: nextList.map((m) => m._id) });
      toast.success('Memory order saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleToggleMemoryPublish = async (m) => {
    try {
      await api.patch(`/home/${m._id}`, { published: !m.published });
      await loadTabData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleCreateMember = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/users', newUser);
      toast.success('Member registered. Password change forced on first login.');
      setNewUser({ fullName: '', nickname: '', email: '', password: '', role: 'MEMBER', accentColor: '#A855F7' });
      await loadTabData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleRoleChange = async (targetId, role) => {
    try {
      await api.patch(`/admin/users/${targetId}/role`, { role });
      toast.success('Role updated.');
      await loadTabData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleToggleSuspend = async (targetId) => {
    try {
      await api.patch(`/admin/users/${targetId}/suspend`);
      toast.success('Account status updated.');
      await loadTabData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await api.post(`/admin/users/${resetTarget._id}/reset-password`, { newPassword: resetPasswordVal });
      toast.success('Password reset.');
      setResetTarget(null);
      setResetPasswordVal('');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      await api.patch('/settings', settingsDraft);
      await refreshSettings();
      toast.success('Website settings saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <header className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 font-marker text-sm text-[#FF8A00]">
            <Shield className="h-4 w-4" />
            With Great Power Comes Great Bakchodi.
          </p>
          <h1 className="mt-1 font-display text-5xl tracking-wide glitch-text">THE CONTROL ROOM</h1>
        </div>
        <span className="w-fit border-2 border-black bg-[#A855F7] px-3 py-1 font-display text-xs tracking-widest text-white brutal-shadow">
          {isSuper ? 'SUPER ADMIN' : 'ADMIN'}
        </span>
      </header>

      {overview && (
        <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {[
            ['Members', overview.members],
            ['Home Pics', overview.homeMemories],
            ['Folders', overview.galleryFolders],
            ['Trips', overview.trips],
            ['Posts', overview.posts],
            ['Polls', overview.polls],
            ['Messages', overview.messages],
            ['Vault', overview.vaultFolders],
          ].map(([label, val]) => (
            <div key={label} className="border-2 border-white/20 bg-[#1A1A1A] p-3 text-center">
              <p className="font-display text-2xl text-[#CCFF00] tabular-nums">{val}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">{label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="mb-8 flex gap-1.5 overflow-x-auto pb-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSearchParams({ tab: id })}
            className={`inline-flex shrink-0 items-center gap-1.5 border-2 px-3.5 py-2 text-xs font-bold uppercase whitespace-nowrap ${
              activeTab === id
                ? 'border-black bg-[#CCFF00] text-[#111] brutal-shadow'
                : 'border-white/20 bg-[#1A1A1A] text-white/75 hover:border-white/50'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <ChaosLoader />
      ) : (
        <div className="space-y-8">
          {activeTab === 'home' && (
            <>
              <form onSubmit={handleUploadMemory} className="border-2 border-[#CCFF00] bg-[#1A1A1A] p-5 brutal-shadow">
                <h2 className="font-display text-2xl text-[#CCFF00]">Add Homepage Polaroid</h2>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <input type="file" accept="image/*" required onChange={(e) => setMemFile(e.target.files?.[0] || null)} className="border border-white/20 bg-[#111] px-3 py-2 text-xs" />
                  <input required value={memForm.caption} onChange={(e) => setMemForm({ ...memForm, caption: e.target.value })} placeholder="Handwritten caption..." className="border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                  <input value={memForm.note} onChange={(e) => setMemForm({ ...memForm, note: e.target.value })} placeholder="Short note (optional)" className="border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                  <input value={memForm.sticker} onChange={(e) => setMemForm({ ...memForm, sticker: e.target.value })} placeholder="Sticker tag (optional)" className="border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                  <div className="flex items-center gap-3 text-xs">
                    <label>Rotation: <input type="number" min={-15} max={15} value={memForm.rotation} onChange={(e) => setMemForm({ ...memForm, rotation: Number(e.target.value) })} className="w-16 border border-white/20 bg-[#111] px-2 py-1" /></label>
                    <label>Tape: <input type="color" value={memForm.tapeColor} onChange={(e) => setMemForm({ ...memForm, tapeColor: e.target.value })} className="h-7 w-10 bg-transparent" /></label>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={memForm.published} onChange={(e) => setMemForm({ ...memForm, published: e.target.checked })} /> Published</label>
                    <select value={memForm.visibility} onChange={(e) => setMemForm({ ...memForm, visibility: e.target.value })} className="border border-white/20 bg-[#111] px-2 py-1">
                      <option value="members">All Members</option>
                      <option value="admins">Admins Only</option>
                    </select>
                  </div>
                </div>
                <button type="submit" className="mt-4 border-2 border-black bg-[#CCFF00] px-5 py-2 text-xs font-bold uppercase text-[#111] brutal-shadow">
                  Upload Memory
                </button>
              </form>

              <div>
                <p className="mb-3 text-xs text-white/60">Drag rows to reorder the Memory Wall.</p>
                <Reorder.Group axis="y" values={memories} onReorder={handleSaveOrder} className="space-y-2.5">
                  {memories.map((m) => (
                    <Reorder.Item key={m._id} value={m} className="flex items-center gap-3 border-2 border-white/20 bg-[#1A1A1A] p-3">
                      <GripVertical className="h-5 w-5 shrink-0 cursor-grab text-white/40" />
                      {m.media?.thumbnailUrl && (
                        <img src={m.media.thumbnailUrl} alt={m.caption} className="h-14 w-14 border border-black object-cover" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-marker text-base">{m.caption}</p>
                        <p className="text-[11px] text-white/55">{m.published ? 'Published' : 'Draft'} · {m.visibility}</p>
                      </div>
                      <button type="button" onClick={() => handleToggleMemoryPublish(m)} className="border border-white/25 px-2.5 py-1 text-[11px] font-bold">
                        {m.published ? 'Unpublish' : 'Publish'}
                      </button>
                      <button type="button" aria-label="Delete memory" onClick={() => setConfirmAction({ kind: 'home', id: m._id, label: m.caption })} className="p-1.5 text-white/50 hover:text-[#FF4081]">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </Reorder.Item>
                  ))}
                </Reorder.Group>
              </div>
            </>
          )}

          {activeTab === 'gallery' && (
            <div className="border-2 border-white/20 bg-[#1A1A1A] p-6">
              <h2 className="font-display text-2xl text-[#CCFF00]">Gallery Folder Management</h2>
              <p className="mt-2 text-sm text-white/75">Create, upload multiple photos/videos, edit captions, rename, and delete folders directly inside the Gallery archive.</p>
              <Link to="/gallery" className="mt-4 inline-block border-2 border-black bg-[#CCFF00] px-5 py-2 text-xs font-bold uppercase text-[#111] brutal-shadow">Open Gallery Manager</Link>
            </div>
          )}

          {activeTab === 'trips' && (
            <div className="border-2 border-white/20 bg-[#1A1A1A] p-6">
              <h2 className="font-display text-2xl text-[#FF8A00]">Trip Album Management</h2>
              <p className="mt-2 text-sm text-white/75">Manage dedicated Side Quest trip albums independently from the regular gallery.</p>
              <Link to="/trips" className="mt-4 inline-block border-2 border-black bg-[#FF8A00] px-5 py-2 text-xs font-bold uppercase text-[#111] brutal-shadow">Open Trips Manager</Link>
            </div>
          )}

          {activeTab === 'vault' && (
            <div className="border-2 border-red-500/60 bg-[#1a0d0d] p-6">
              <h2 className="font-display text-2xl text-red-500">Classified Secret Vault</h2>
              <p className="mt-2 text-sm text-white/75">Private authenticated media requires admin password re-verification.</p>
              <Link to="/vault" className="mt-4 inline-block border-2 border-black bg-red-600 px-5 py-2 text-xs font-bold uppercase text-white brutal-shadow">Enter Vault</Link>
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="border-2 border-white/20 bg-[#1A1A1A] p-6">
              <h2 className="font-display text-2xl text-[#CCFF00]">Chat Controls</h2>
              <p className="mt-2 text-sm text-white/75">Pin, unpin, and delete messages right inside The Adda. Super Admin can pause or resume chat under Customize.</p>
              <Link to="/chat" className="mt-4 inline-block border-2 border-black bg-[#CCFF00] px-5 py-2 text-xs font-bold uppercase text-[#111] brutal-shadow">Open The Adda</Link>
            </div>
          )}

          {activeTab === 'posts' && (
            <div className="space-y-3">
              {posts.map((p) => (
                <div key={p._id} className="flex items-center justify-between gap-4 border-2 border-white/20 bg-[#1A1A1A] p-4">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase text-[#CCFF00]">{p.type} · {p.visibility} {p.pinned ? '· PINNED' : ''}</p>
                    <p className="truncate font-bold">{p.title || p.content || '(media post)'}</p>
                    <p className="text-xs text-white/55">By {p.author?.nickname} · {formatShortDate(p.createdAt)}</p>
                  </div>
                  <button type="button" onClick={() => setConfirmAction({ kind: 'post', id: p._id, label: p.title || 'this post' })} className="p-2 text-[#FF4081]">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'polls' && (
            <div className="space-y-3">
              {polls.map((poll) => (
                <div key={poll._id} className="flex flex-wrap items-center justify-between gap-4 border-2 border-white/20 bg-[#1A1A1A] p-4">
                  <div>
                    <p className="font-display text-xl text-[#CCFF00]">{poll.question}</p>
                    <p className="text-xs text-white/60 tabular-nums">{poll.results?.totalVotes || 0} vote(s) · {poll.closed ? 'CLOSED' : 'OPEN'}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.patch(`/polls/${poll._id}`, { closed: !poll.closed });
                        await loadTabData();
                      }}
                      className="border border-white/25 px-3 py-1.5 text-xs font-bold"
                    >
                      {poll.closed ? 'Reopen' : 'Close'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction({ kind: 'poll', id: poll._id, label: poll.question })}
                      className="border border-[#FF4081] px-3 py-1.5 text-xs font-bold text-[#FF4081]"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'members' && isSuper && (
            <>
              <form onSubmit={handleCreateMember} className="border-2 border-[#A855F7] bg-[#1A1A1A] p-5 brutal-shadow">
                <h2 className="flex items-center gap-2 font-display text-2xl text-[#A855F7]">
                  <UserPlus className="h-5 w-5" /> Register Friend / Admin
                </h2>
                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  <input required value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} placeholder="Full name" className="border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                  <input required value={newUser.nickname} onChange={(e) => setNewUser({ ...newUser, nickname: e.target.value })} placeholder="Nickname" className="border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                  <input required type="email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} placeholder="Email" className="border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                  <input required type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} placeholder="Temp password (10+ chars)" className="border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                  <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="border border-white/20 bg-[#111] px-3 py-2 text-sm">
                    <option value="MEMBER">Member</option>
                    <option value="ADMIN">Admin</option>
                  </select>
                  <button type="submit" className="border-2 border-black bg-[#A855F7] px-4 py-2 text-xs font-bold uppercase text-white brutal-shadow">
                    Create Account
                  </button>
                </div>
              </form>

              <div className="overflow-x-auto border-2 border-white/20 bg-[#1A1A1A]">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="border-b border-white/15 bg-[#121212] uppercase text-white/60">
                    <tr>
                      <th className="p-3">Member</th>
                      <th className="p-3">Email</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u._id} className="border-b border-white/10">
                        <td className="p-3 font-bold">{u.nickname} <span className="font-normal text-white/50">({u.fullName})</span></td>
                        <td className="p-3 text-white/75">{u.email}</td>
                        <td className="p-3">
                          {u.isPrimarySuperAdmin ? (
                            <span className="font-bold text-[#CCFF00]">SUPER_ADMIN (Protected)</span>
                          ) : (
                            <select value={u.role} onChange={(e) => handleRoleChange(u._id, e.target.value)} className="border border-white/20 bg-[#111] px-2 py-1">
                              <option value="MEMBER">MEMBER</option>
                              <option value="ADMIN">ADMIN</option>
                            </select>
                          )}
                        </td>
                        <td className="p-3">{u.suspended ? <span className="text-[#FF4081]">Suspended</span> : <span className="text-[#CCFF00]">Active</span>}</td>
                        <td className="p-3">
                          {!u.isPrimarySuperAdmin && (
                            <div className="flex gap-2">
                              <button type="button" onClick={() => handleToggleSuspend(u._id)} className="border border-white/25 px-2 py-1">
                                {u.suspended ? 'Reactivate' : 'Suspend'}
                              </button>
                              <button type="button" onClick={() => setResetTarget(u)} className="border border-[#FF8A00] px-2 py-1 text-[#FF8A00]">
                                Reset PW
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeTab === 'branding' && settingsDraft && (
            <form onSubmit={handleSaveSettings} className="space-y-4 border-2 border-[#CCFF00] bg-[#1A1A1A] p-6 brutal-shadow">
              <h2 className="font-display text-2xl text-[#CCFF00]">Website Branding & Controls</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase">Group Name</label>
                  <input value={settingsDraft.groupName || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, groupName: e.target.value })} className="w-full border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase">Tagline</label>
                  <input value={settingsDraft.tagline || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, tagline: e.target.value })} className="w-full border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-bold uppercase">Homepage Subtitle</label>
                  <input value={settingsDraft.heroSubtitle || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, heroSubtitle: e.target.value })} className="w-full border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase">Super Admin Label</label>
                  <input value={settingsDraft.roleLabels?.SUPER_ADMIN || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, roleLabels: { ...settingsDraft.roleLabels, SUPER_ADMIN: e.target.value } })} className="w-full border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase">Admin Label</label>
                  <input value={settingsDraft.roleLabels?.ADMIN || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, roleLabels: { ...settingsDraft.roleLabels, ADMIN: e.target.value } })} className="w-full border border-white/20 bg-[#111] px-3 py-2 text-sm" />
                </div>
              </div>

              {isSuper && (
                <div className="flex flex-wrap gap-5 border-t border-white/15 pt-4 text-xs">
                  <label className="flex items-center gap-2"><input type="checkbox" checked={settingsDraft.chatEnabled !== false} onChange={(e) => setSettingsDraft({ ...settingsDraft, chatEnabled: e.target.checked })} /> Group Chat Enabled</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={settingsDraft.postingEnabled !== false} onChange={(e) => setSettingsDraft({ ...settingsDraft, postingEnabled: e.target.checked })} /> Wall Posting Enabled</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(settingsDraft.requirePostApproval)} onChange={(e) => setSettingsDraft({ ...settingsDraft, requirePostApproval: e.target.checked })} /> Require Post Approval</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={settingsDraft.requireVaultPasswordReentry !== false} onChange={(e) => setSettingsDraft({ ...settingsDraft, requireVaultPasswordReentry: e.target.checked })} /> Vault Password Re-entry</label>
                </div>
              )}

              <button type="submit" className="inline-flex items-center gap-2 border-2 border-black bg-[#CCFF00] px-6 py-2.5 text-xs font-bold uppercase text-[#111] brutal-shadow">
                <Save className="h-4 w-4" /> Save Settings
              </button>
            </form>
          )}

          {activeTab === 'logs' && isSuper && (
            <div className="overflow-x-auto border-2 border-white/20 bg-[#1A1A1A]">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-white/15 bg-[#121212] uppercase text-white/60">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">Actor</th>
                    <th className="p-3">Action</th>
                    <th className="p-3">Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l._id} className="border-b border-white/10">
                      <td className="whitespace-nowrap p-3 tabular-nums text-white/55">{new Date(l.createdAt).toLocaleString()}</td>
                      <td className="p-3 font-bold">{l.actor?.nickname || l.actorEmail}</td>
                      <td className="p-3 font-mono text-[#CCFF00]">{l.action}</td>
                      <td className="p-3 text-white/80">{l.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={handleResetPassword} className="w-full max-w-md border-2 border-[#FF8A00] bg-[#1A1A1A] p-6">
            <h3 className="font-display text-2xl text-[#FF8A00]">Reset Password</h3>
            <p className="mt-1 text-xs text-white/70">Set a temporary password for {resetTarget.email}.</p>
            <input type="password" required minLength={10} value={resetPasswordVal} onChange={(e) => setResetPasswordVal(e.target.value)} placeholder="Min 10 characters" className="mt-4 w-full border border-white/25 bg-[#111] px-3 py-2 text-sm" />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setResetTarget(null)} className="border border-white/25 px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="bg-[#FF8A00] px-4 py-2 text-xs font-bold text-[#111]">Reset</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmAction)}
        title="Confirm Deletion"
        message={`Permanently delete "${confirmAction?.label}"?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          const { kind, id } = confirmAction;
          setConfirmAction(null);
          try {
            if (kind === 'home') await api.delete(`/home/${id}`);
            if (kind === 'post') await api.delete(`/posts/${id}`);
            if (kind === 'poll') await api.delete(`/polls/${id}`);
            toast.success('Deleted.');
            await loadTabData();
          } catch (err) {
            toast.error(getApiErrorMessage(err));
          }
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
