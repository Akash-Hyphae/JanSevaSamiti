import { useCallback, useEffect, useState } from 'react';
import { Calendar, Lock, MapPin, Pin, Plus, Send, Trash2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import toast from 'react-hot-toast';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { Avatar, ChaosLoader, EmptyStateBox } from '../components/Stickers.jsx';
import {
  POST_TYPES,
  REACTION_EMOJIS,
  RSVP_OPTIONS,
  formatRelativeTime,
  formatShortDate,
  isAdminRole,
} from '../utils/constants.js';

export function WallPage() {
  const { user, settings } = useAuth();
  const { socket } = useSocket();
  const isAdmin = isAdminRole(user?.role);

  const [tab, setTab] = useState('members'); // 'members' | 'admins'
  const [filterType, setFilterType] = useState('');
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [postType, setPostType] = useState('general');
  const [visibility, setVisibility] = useState('members');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [files, setFiles] = useState([]);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollMultiple, setPollMultiple] = useState(false);
  const [pollAnonymous, setPollAnonymous] = useState(false);
  const [pollDeadline, setPollDeadline] = useState('');
  const [eventData, setEventData] = useState({ title: '', date: '', time: '', location: '', estimatedBudget: '', rsvpDeadline: '' });
  const [submitting, setSubmitting] = useState(false);
  const [commentInputs, setCommentInputs] = useState({});

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/posts', {
        params: { visibility: tab, type: filterType || undefined },
      });
      setPosts(res.data?.data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tab, filterType]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  useEffect(() => {
    if (!socket) return;
    const onNew = (post) => {
      if (post.visibility !== tab) return;
      setPosts((prev) => (prev.some((p) => p._id === post._id) ? prev : [post, ...prev]));
    };
    const onDeleted = ({ _id }) => setPosts((prev) => prev.filter((p) => p._id !== _id));
    const onPollUpdated = ({ pollId, results }) => {
      setPosts((prev) =>
        prev.map((p) =>
          p.linkedPoll?._id === pollId
            ? { ...p, linkedPoll: { ...p.linkedPoll, results: { ...results, myVote: p.linkedPoll.results?.myVote || [] } } }
            : p
        )
      );
    };
    const onRsvpUpdated = ({ eventId, rsvpSummary }) => {
      setPosts((prev) =>
        prev.map((p) => (p.linkedEvent?._id === eventId ? { ...p, linkedEvent: { ...p.linkedEvent, rsvpSummary } } : p))
      );
    };
    const onCommentNew = ({ postId, comment }) => {
      setPosts((prev) =>
        prev.map((p) =>
          p._id === postId && !(p.comments || []).some((c) => c._id === comment._id)
            ? { ...p, comments: [...(p.comments || []), comment] }
            : p
        )
      );
    };
    const onReaction = ({ targetType, targetId, reactions }) => {
      if (targetType !== 'post') return;
      setPosts((prev) => prev.map((p) => (p._id === targetId ? { ...p, reactions } : p)));
    };

    socket.on('wall:post:new', onNew);
    socket.on('wall:post:deleted', onDeleted);
    socket.on('poll:updated', onPollUpdated);
    socket.on('event:rsvp:updated', onRsvpUpdated);
    socket.on('wall:comment:new', onCommentNew);
    socket.on('reaction:updated', onReaction);
    return () => {
      socket.off('wall:post:new', onNew);
      socket.off('wall:post:deleted', onDeleted);
      socket.off('poll:updated', onPollUpdated);
      socket.off('event:rsvp:updated', onRsvpUpdated);
      socket.off('wall:comment:new', onCommentNew);
      socket.off('reaction:updated', onReaction);
    };
  }, [socket, tab]);

  const handleCreatePost = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('type', postType);
      fd.append('visibility', isAdmin ? visibility : 'members');
      fd.append('title', title.trim());
      fd.append('content', content.trim());
      files.forEach((f) => fd.append('files', f));
      if (postType === 'poll') {
        fd.append(
          'pollData',
          JSON.stringify({
            question: pollQuestion.trim(),
            options: pollOptions.map((o) => o.trim()).filter(Boolean),
            allowMultiple: pollMultiple,
            isAnonymous: pollAnonymous,
            deadline: pollDeadline || null,
          })
        );
      }
      if (postType === 'event') {
        fd.append('eventData', JSON.stringify({ ...eventData, title: eventData.title || title }));
      }
      const res = await api.post('/posts', fd);
      toast.success(res.data?.message || 'Kaand Successfully Uploaded.');
      if (postType === 'event') {
        confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 }, colors: ['#CCFF00', '#FF4081', '#FF8A00', '#A855F7'] });
      }
      setTitle('');
      setContent('');
      setFiles([]);
      setPollQuestion('');
      setPollOptions(['', '']);
      setEventData({ title: '', date: '', time: '', location: '', estimatedBudget: '', rsvpDeadline: '' });
      await loadPosts();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVote = async (pollId, optionIndexes) => {
    try {
      const res = await api.post(`/polls/${pollId}/vote`, { optionIndexes });
      toast.success('Vote Registered, Democracy Zindabad.');
      const results = res.data?.data?.results;
      setPosts((prev) =>
        prev.map((p) => (p.linkedPoll?._id === pollId ? { ...p, linkedPoll: { ...p.linkedPoll, results } } : p))
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleRsvp = async (eventId, status) => {
    try {
      const res = await api.post(`/events/${eventId}/rsvp`, { status });
      toast.success('RSVP updated.');
      setPosts((prev) =>
        prev.map((p) =>
          p.linkedEvent?._id === eventId
            ? { ...p, linkedEvent: { ...p.linkedEvent, rsvpSummary: res.data.data.rsvpSummary, myRsvp: status } }
            : p
        )
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleComment = async (postId) => {
    const val = (commentInputs[postId] || '').trim();
    if (!val) return;
    try {
      await api.post(`/comments/${postId}`, { content: val });
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleReact = async (postId, emoji) => {
    try {
      await api.post('/reactions/toggle', { targetType: 'post', targetId: postId, emoji });
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeletePost = async (postId) => {
    try {
      await api.delete(`/posts/${postId}`);
      toast.success('Post deleted.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleTogglePin = async (post) => {
    try {
      await api.patch(`/posts/${post._id}`, { pinned: !post.pinned });
      await loadPosts();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-marker text-sm text-[#FF4081]">Announcements, Kaand & Unnecessary Opinions.</p>
          <h1 className="mt-1 font-display text-5xl tracking-wide glitch-text">THE WALL</h1>
        </div>
        {isAdmin && (
          <div className="flex border-2 border-white/25 bg-[#1A1A1A] p-1">
            <button
              type="button"
              onClick={() => setTab('members')}
              className={`px-3 py-1.5 text-xs font-bold uppercase ${tab === 'members' ? 'bg-[#CCFF00] text-[#111]' : 'text-white/70'}`}
            >
              All Members
            </button>
            <button
              type="button"
              onClick={() => setTab('admins')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold uppercase ${tab === 'admins' ? 'bg-red-600 text-white' : 'text-red-300'}`}
            >
              <Lock className="h-3 w-3" />
              Admins Only
            </button>
          </div>
        )}
      </header>

      {/* Post Composer */}
      <form onSubmit={handleCreatePost} className="mb-10 border-2 border-[#CCFF00] bg-[#1A1A1A] p-5 brutal-shadow-purple">
        <div className="mb-3 flex flex-wrap gap-1.5">
          {POST_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPostType(t.id)}
              className={`border px-2.5 py-1 text-[11px] font-bold uppercase ${
                postType === t.id ? 'border-black bg-[#CCFF00] text-[#111]' : 'border-white/15 bg-[#111] text-white/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Optional headline..."
          className="mb-2 w-full border-2 border-white/15 bg-[#111] px-3 py-2 text-sm font-bold focus:border-[#CCFF00] focus:outline-none"
        />
        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Aaj Kya Kaand Hua?"
          className="w-full border-2 border-white/15 bg-[#111] px-3 py-2.5 text-sm focus:border-[#CCFF00] focus:outline-none"
        />

        {postType === 'poll' && (
          <div className="mt-3 space-y-2 border border-[#FF8A00]/40 bg-[#121212] p-3">
            <input
              required
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Agla Get-Together Kahan Karein?"
              className="w-full border border-white/20 bg-black px-3 py-2 text-sm"
            />
            {pollOptions.map((opt, idx) => (
              <input
                key={idx}
                required={idx < 2}
                value={opt}
                onChange={(e) => setPollOptions((prev) => prev.map((o, i) => (i === idx ? e.target.value : o)))}
                placeholder={`Option ${idx + 1}`}
                className="w-full border border-white/15 bg-black px-3 py-1.5 text-xs"
              />
            ))}
            {pollOptions.length < 8 && (
              <button type="button" onClick={() => setPollOptions((p) => [...p, ''])} className="inline-flex items-center gap-1 text-xs font-bold text-[#CCFF00]">
                <Plus className="h-3.5 w-3.5" /> Add option
              </button>
            )}
            <div className="flex flex-wrap gap-4 pt-1 text-xs">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={pollMultiple} onChange={(e) => setPollMultiple(e.target.checked)} /> Multi-choice</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={pollAnonymous} onChange={(e) => setPollAnonymous(e.target.checked)} /> Anonymous</label>
              <input type="datetime-local" value={pollDeadline} onChange={(e) => setPollDeadline(e.target.value)} className="border border-white/20 bg-black px-2 py-1 text-xs" />
            </div>
          </div>
        )}

        {postType === 'event' && (
          <div className="mt-3 grid gap-2 border border-[#FF8A00]/40 bg-[#121212] p-3 sm:grid-cols-2">
            <input required value={eventData.title} onChange={(e) => setEventData({ ...eventData, title: e.target.value })} placeholder="Event title" className="border border-white/20 bg-black px-3 py-2 text-xs" />
            <input required value={eventData.location} onChange={(e) => setEventData({ ...eventData, location: e.target.value })} placeholder="Location" className="border border-white/20 bg-black px-3 py-2 text-xs" />
            <input required type="date" value={eventData.date} onChange={(e) => setEventData({ ...eventData, date: e.target.value })} className="border border-white/20 bg-black px-3 py-2 text-xs" />
            <input value={eventData.time} onChange={(e) => setEventData({ ...eventData, time: e.target.value })} placeholder="Time (e.g. 7:00 PM)" className="border border-white/20 bg-black px-3 py-2 text-xs" />
            <input value={eventData.estimatedBudget} onChange={(e) => setEventData({ ...eventData, estimatedBudget: e.target.value })} placeholder="Estimated budget" className="border border-white/20 bg-black px-3 py-2 text-xs" />
            <input type="datetime-local" value={eventData.rsvpDeadline} onChange={(e) => setEventData({ ...eventData, rsvpDeadline: e.target.value })} className="border border-white/20 bg-black px-3 py-2 text-xs" />
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <input type="file" multiple accept="image/*,video/*" onChange={(e) => setFiles(Array.from(e.target.files || []))} className="max-w-[200px] text-xs text-white/70" />
            {isAdmin && (
              <select value={visibility} onChange={(e) => setVisibility(e.target.value)} className="border border-white/25 bg-[#111] px-2.5 py-1.5 text-xs">
                <option value="members">All Group Members</option>
                <option value="admins">Admins Only (Private)</option>
              </select>
            )}
          </div>
          <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 border-2 border-black bg-[#CCFF00] px-5 py-2 text-xs font-bold uppercase text-[#111] brutal-shadow disabled:opacity-60">
            <Send className="h-4 w-4" />
            {submitting ? 'Posting...' : 'Post It'}
          </button>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="mb-6 flex flex-wrap gap-2">
        <button type="button" onClick={() => setFilterType('')} className={`border px-3 py-1 text-xs font-bold ${!filterType ? 'border-black bg-[#F5F5F0] text-[#111]' : 'border-white/20 text-white/70'}`}>All</button>
        {['announcement', 'event', 'poll', 'meme', 'news'].map((t) => (
          <button key={t} type="button" onClick={() => setFilterType(t)} className={`border px-3 py-1 text-xs font-bold capitalize ${filterType === t ? 'border-black bg-[#FF8A00] text-[#111]' : 'border-white/20 text-white/70'}`}>
            {t}
          </button>
        ))}
      </div>

      {loading ? (
        <ChaosLoader label="Reading the wall..." />
      ) : posts.length === 0 ? (
        <EmptyStateBox title="QUIET WALL" message={settings?.emptyStates?.wall || 'Silence before the storm. Aaj kya kaand hua?'} />
      ) : (
        <div className="space-y-8">
          {posts.map((post) => {
            const isOwner = String(post.author?._id) === String(user?._id);
            const frameClass =
              post.type === 'announcement'
                ? 'border-[#CCFF00] bg-[#1a1f10] brutal-shadow-lime'
                : post.type === 'news'
                ? 'border-[#F5F5F0] bg-[#F5F5F0] text-[#111111] brutal-shadow-pink'
                : post.type === 'event'
                ? 'border-[#FF8A00] bg-[#1f1710] brutal-shadow-orange'
                : post.type === 'meme'
                ? 'border-[#FF4081] bg-[#1b1216] brutal-shadow-pink'
                : 'border-white/25 bg-[#1A1A1A] brutal-shadow';

            const reactionMap = {};
            for (const r of post.reactions || []) reactionMap[r.emoji] = (reactionMap[r.emoji] || 0) + 1;

            return (
              <article key={post._id} className={`border-2 p-5 ${frameClass}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar user={post.author} size="sm" />
                    <div>
                      <p className="text-sm font-bold">{post.author?.nickname}</p>
                      <p className={`text-[11px] ${post.type === 'news' ? 'text-zinc-600' : 'text-white/55'}`}>
                        {post.type.toUpperCase()} · {formatRelativeTime(post.createdAt)}
                        {post.pinned ? ' · PINNED' : ''}
                        {post.visibility === 'admins' ? ' · ADMIN ONLY' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {isAdmin && (
                      <button type="button" aria-label="Pin post" onClick={() => handleTogglePin(post)} className="p-1.5 opacity-60 hover:opacity-100">
                        <Pin className="h-4 w-4" />
                      </button>
                    )}
                    {(isOwner || isAdmin) && (
                      <button type="button" aria-label="Delete post" onClick={() => handleDeletePost(post._id)} className="p-1.5 text-[#FF4081] opacity-70 hover:opacity-100">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {post.title && <h2 className="mt-4 font-display text-3xl tracking-wide">{post.title}</h2>}
                {post.content && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{post.content}</p>}

                {(post.media || []).length > 0 && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {post.media.map((m) =>
                      m.resourceType === 'video' ? (
                        <video key={m._id} src={m.url} controls playsInline className="w-full border-2 border-black" />
                      ) : (
                        <img key={m._id} src={m.url || m.thumbnailUrl} alt={post.title || 'Post attachment'} referrerPolicy="no-referrer" className="w-full border-2 border-black object-cover" />
                      )
                    )}
                  </div>
                )}

                {post.linkedEvent && (
                  <div className="mt-4 border-2 border-[#FF8A00] bg-black/40 p-4 text-sm text-[#F5F5F0]">
                    <div className="flex flex-wrap gap-4 text-xs font-bold text-[#FF8A00]">
                      <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {formatShortDate(post.linkedEvent.date)} {post.linkedEvent.time}</span>
                      <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {post.linkedEvent.location}</span>
                      {post.linkedEvent.estimatedBudget && <span>Budget: {post.linkedEvent.estimatedBudget}</span>}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {RSVP_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleRsvp(post.linkedEvent._id, opt.id)}
                          style={{
                            backgroundColor: post.linkedEvent.myRsvp === opt.id ? opt.color : 'transparent',
                            color: post.linkedEvent.myRsvp === opt.id ? opt.text : '#F5F5F0',
                            borderColor: opt.color,
                          }}
                          className="border-2 px-3 py-1.5 text-xs font-bold"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {post.linkedEvent.rsvpSummary && (
                      <p className="mt-3 text-xs text-white/70 tabular-nums">
                        Going: {post.linkedEvent.rsvpSummary.counts.going} · Maybe: {post.linkedEvent.rsvpSummary.counts.maybe} · Out: {post.linkedEvent.rsvpSummary.counts.not_going} · Pending: {post.linkedEvent.rsvpSummary.counts.pending}
                      </p>
                    )}
                  </div>
                )}

                {post.linkedPoll && post.linkedPoll.results && (
                  <div className="mt-4 space-y-2 border-2 border-[#CCFF00]/60 bg-black/40 p-4 text-[#F5F5F0]">
                    <p className="font-display text-xl tracking-wide text-[#CCFF00]">{post.linkedPoll.question}</p>
                    {post.linkedPoll.isAnonymous && <p className="text-[10px] uppercase tracking-widest text-white/50">Anonymous Poll</p>}
                    {post.linkedPoll.results.options.map((opt) => {
                      const selected = post.linkedPoll.results.myVote?.includes(opt.index);
                      return (
                        <button
                          key={opt.index}
                          type="button"
                          disabled={post.linkedPoll.results.isClosed}
                          onClick={() => {
                            const prev = post.linkedPoll.results.myVote || [];
                            const next = post.linkedPoll.allowMultiple
                              ? prev.includes(opt.index)
                                ? prev.filter((i) => i !== opt.index)
                                : [...prev, opt.index]
                              : [opt.index];
                            if (next.length) handleVote(post.linkedPoll._id, next);
                          }}
                          className={`relative w-full overflow-hidden border-2 px-3 py-2 text-left text-xs font-bold ${
                            selected ? 'border-[#CCFF00]' : 'border-white/20 hover:border-white/50'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 bg-[#A855F7]/35 transition-all duration-300"
                            style={{ width: `${opt.percentage}%` }}
                          />
                          <span className="relative flex items-center justify-between gap-2">
                            <span>{opt.text}</span>
                            <span className="tabular-nums">{opt.percentage}% ({opt.count})</span>
                          </span>
                        </button>
                      );
                    })}
                    <p className="pt-1 text-[11px] text-white/55 tabular-nums">
                      {post.linkedPoll.results.totalVotes} vote(s){post.linkedPoll.results.isClosed ? ' · CLOSED' : ''}
                    </p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-current/15 pt-3">
                  {REACTION_EMOJIS.slice(0, 6).map((em) => (
                    <button key={em} type="button" onClick={() => handleReact(post._id, em)} className="border border-current/20 px-2 py-0.5 text-xs hover:border-[#CCFF00]">
                      {em} {reactionMap[em] ? <span className="tabular-nums">{reactionMap[em]}</span> : null}
                    </button>
                  ))}
                </div>

                {/* Comments */}
                <div className="mt-3 space-y-2 border-t border-current/15 pt-3">
                  {(post.comments || []).map((c) => (
                    <div key={c._id} className="text-xs">
                      <span className="font-bold">{c.author?.nickname}: </span>
                      <span>{c.content}</span>
                    </div>
                  ))}
                  <div className="flex gap-2 pt-1">
                    <input
                      value={commentInputs[post._id] || ''}
                      onChange={(e) => setCommentInputs((prev) => ({ ...prev, [post._id]: e.target.value }))}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleComment(post._id))}
                      placeholder="Write a reply..."
                      className={`min-w-0 flex-1 border px-2.5 py-1.5 text-xs ${post.type === 'news' ? 'border-black/25 bg-white text-black' : 'border-white/20 bg-black/50 text-white'}`}
                    />
                    <button type="button" onClick={() => handleComment(post._id)} className="border-2 border-black bg-[#CCFF00] px-3 py-1 text-xs font-bold text-[#111]">
                      Reply
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
