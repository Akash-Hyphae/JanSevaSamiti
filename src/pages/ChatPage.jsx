import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Edit3,
  Mic,
  Paperclip,
  Pin,
  Reply,
  Search,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { Avatar, ChaosLoader } from '../components/Stickers.jsx';
import { Lightbox } from '../components/Lightbox.jsx';
import { REACTION_EMOJIS, formatShortDate, isAdminRole } from '../utils/constants.js';

export function ChatPage() {
  const { user, settings } = useAuth();
  const { socket, onlineUserIds } = useSocket();
  const isAdmin = isAdminRole(user?.role);

  const [members, setMembers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [pinned, setPinned] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [replyTo, setReplyTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState([]);
  const [recording, setRecording] = useState(false);
  const [showPinned, setShowPinned] = useState(false);
  const [emojiMenuId, setEmojiMenuId] = useState(null);
  const [lightboxMedia, setLightboxMedia] = useState(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const scrollToBottom = () => bottomRef.current?.scrollIntoView({ behavior: 'smooth' });

  const loadInitial = useCallback(async () => {
    try {
      const [mRes, msgRes, pinRes] = await Promise.all([
        api.get('/users'),
        api.get('/chat/messages', { params: { limit: 40, search: search || undefined } }),
        api.get('/chat/pinned'),
      ]);
      setMembers(mRes.data?.data || []);
      setMessages(msgRes.data?.data?.messages || []);
      setHasMore(Boolean(msgRes.data?.data?.hasMore));
      setPinned(pinRes.data?.data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!socket) return;
    const onNew = (msg) => {
      setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
      setTimeout(scrollToBottom, 50);
    };
    const onUpdated = (payload) => {
      setMessages((prev) =>
        prev.map((m) => (m._id === payload._id ? { ...m, text: payload.text, editedAt: payload.editedAt } : m))
      );
    };
    const onDeleted = ({ _id }) => {
      setMessages((prev) =>
        prev.map((m) => (m._id === _id ? { ...m, deleted: true, text: '', attachments: [], gifUrl: '' } : m))
      );
    };
    const onPinned = ({ _id, pinned: isPinned }) => {
      setMessages((prev) => prev.map((m) => (m._id === _id ? { ...m, pinned: isPinned } : m)));
      api.get('/chat/pinned').then((res) => setPinned(res.data?.data || [])).catch(() => {});
    };
    const onTyping = ({ userId, nickname, isTyping }) => {
      if (String(userId) === String(user?._id)) return;
      setTypingUsers((prev) => {
        const filtered = prev.filter((t) => t.userId !== userId);
        return isTyping ? [...filtered, { userId, nickname }] : filtered;
      });
    };
    const onReaction = ({ targetType, targetId, reactions }) => {
      if (targetType !== 'message') return;
      setMessages((prev) => prev.map((m) => (m._id === targetId ? { ...m, reactions } : m)));
    };

    socket.on('chat:message:new', onNew);
    socket.on('chat:message:updated', onUpdated);
    socket.on('chat:message:deleted', onDeleted);
    socket.on('chat:message:pinned', onPinned);
    socket.on('chat:typing', onTyping);
    socket.on('reaction:updated', onReaction);

    return () => {
      socket.off('chat:message:new', onNew);
      socket.off('chat:message:updated', onUpdated);
      socket.off('chat:message:deleted', onDeleted);
      socket.off('chat:message:pinned', onPinned);
      socket.off('chat:typing', onTyping);
      socket.off('reaction:updated', onReaction);
    };
  }, [socket, user?._id]);

  const loadOlder = async () => {
    if (!messages.length) return;
    try {
      const res = await api.get('/chat/messages', {
        params: { before: messages[0]._id, limit: 30 },
      });
      const older = res.data?.data?.messages || [];
      setMessages((prev) => [...older, ...prev]);
      setHasMore(Boolean(res.data?.data?.hasMore));
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleTextChange = (val) => {
    setText(val);
    if (!socket) return;
    socket.emit('chat:typing:start');
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('chat:typing:stop');
    }, 1500);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim() && !files.length) return;
    setSending(true);
    try {
      if (editingMsg) {
        await api.patch(`/chat/messages/${editingMsg._id}`, { text: text.trim() });
        setEditingMsg(null);
      } else {
        const fd = new FormData();
        if (text.trim()) fd.append('text', text.trim());
        if (replyTo) fd.append('replyTo', replyTo._id);
        // Extract @mentions matching member nicknames
        const mentionedIds = members
          .filter((m) => text.toLowerCase().includes(`@${m.nickname.toLowerCase()}`))
          .map((m) => m._id);
        mentionedIds.forEach((id) => fd.append('mentions', id));
        files.forEach((f) => fd.append('files', f));
        await api.post('/chat/messages', fd);
      }
      setText('');
      setFiles([]);
      setReplyTo(null);
      socket?.emit('chat:typing:stop');
      scrollToBottom();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const handleVoiceToggle = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      audioChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const voiceFile = new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' });
        setFiles((prev) => [...prev, voiceFile]);
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      toast.error('Microphone permission denied.');
    }
  };

  const handleReaction = async (messageId, emoji) => {
    setEmojiMenuId(null);
    try {
      await api.post('/reactions/toggle', { targetType: 'message', targetId: messageId, emoji });
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handlePin = async (messageId) => {
    try {
      await api.post(`/chat/messages/${messageId}/pin`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (messageId) => {
    try {
      await api.delete(`/chat/messages/${messageId}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const groupedMessages = useMemo(() => {
    const out = [];
    let lastDate = '';
    for (const msg of messages) {
      const dateKey = formatShortDate(msg.createdAt);
      if (dateKey !== lastDate) {
        out.push({ kind: 'date', key: `date-${msg._id}`, label: dateKey });
        lastDate = dateKey;
      }
      out.push({ kind: 'msg', key: msg._id, msg });
    }
    return out;
  }, [messages]);

  if (loading) return <ChaosLoader label="Entering The Adda..." />;

  return (
    <div className="flex h-[calc(100vh-64px)] flex-col lg:h-screen lg:flex-row">
      {/* Main Chat Pane */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#111111]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-white/15 bg-[#161616] px-4 py-3">
          <div>
            <h1 className="font-display text-2xl tracking-wider text-[#CCFF00]">THE ADDA</h1>
            <p className="font-marker text-xs text-[#F5F5F0]/65">7 Log, 700 Problems.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search chat..."
                className="w-36 border border-white/20 bg-[#111111] py-1.5 pl-8 pr-2 text-xs sm:w-48"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowPinned((v) => !v)}
              className={`inline-flex items-center gap-1 border px-2.5 py-1.5 text-xs font-bold ${
                showPinned ? 'border-black bg-[#FF8A00] text-[#111]' : 'border-white/20 text-[#F5F5F0]/80'
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
              <span className="tabular-nums">{pinned.length}</span>
            </button>
          </div>
        </header>

        {showPinned && (
          <div className="max-h-40 overflow-y-auto border-b border-[#FF8A00]/40 bg-[#1d1810] px-4 py-2 text-xs">
            {pinned.length === 0 ? (
              <p className="text-white/50">No pinned messages yet.</p>
            ) : (
              pinned.map((p) => (
                <div key={p._id} className="border-b border-white/10 py-1.5 last:border-b-0">
                  <span className="font-bold text-[#FF8A00]">{p.sender?.nickname}: </span>
                  <span>{p.text || 'Attachment'}</span>
                </div>
              ))
            )}
          </div>
        )}

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {hasMore && (
            <button
              type="button"
              onClick={loadOlder}
              className="mx-auto block border border-white/20 px-4 py-1 text-xs text-[#CCFF00] hover:border-[#CCFF00]"
            >
              Load older chaos
            </button>
          )}

          {messages.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-marker text-2xl text-[#F5F5F0]/60">
                {settings?.emptyStates?.chat || '7 Log, 700 Problems. Start the bakchodi.'}
              </p>
            </div>
          ) : (
            groupedMessages.map((entry) => {
              if (entry.kind === 'date') {
                return (
                  <div key={entry.key} className="flex items-center gap-3 py-2">
                    <span className="h-px flex-1 bg-white/15" />
                    <span className="font-mono text-[10px] uppercase tracking-widest text-white/50">
                      {entry.label}
                    </span>
                    <span className="h-px flex-1 bg-white/15" />
                  </div>
                );
              }
              const msg = entry.msg;
              const isMine = String(msg.sender?._id) === String(user?._id);
              const accent = msg.sender?.accentColor || '#CCFF00';

              const reactionGroups = {};
              for (const r of msg.reactions || []) {
                reactionGroups[r.emoji] = (reactionGroups[r.emoji] || 0) + 1;
              }

              return (
                <div key={entry.key} className={`group flex gap-3 ${isMine ? 'flex-row-reverse' : ''}`}>
                  <Avatar user={msg.sender} size="sm" />
                  <div className={`max-w-[78%] ${isMine ? 'items-end' : 'items-start'} flex flex-col`}>
                    <div className="mb-1 flex items-center gap-2 text-[11px]">
                      <span className="font-bold" style={{ color: accent }}>
                        {msg.sender?.nickname || 'Legend'}
                      </span>
                      <span className="text-white/40 tabular-nums">
                        {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {msg.pinned && <span className="text-[#FF8A00]">Pinned</span>}
                      {msg.editedAt && <span className="text-white/35">(edited)</span>}
                    </div>

                    <div
                      className={`relative border-2 px-3.5 py-2 text-sm ${
                        msg.deleted
                          ? 'border-white/10 bg-[#181818] italic text-white/40'
                          : isMine
                          ? 'border-black bg-[#CCFF00] text-[#111111] brutal-shadow'
                          : 'border-white/20 bg-[#1A1A1A] text-[#F5F5F0]'
                      }`}
                    >
                      {msg.replyTo && !msg.deleted && (
                        <div className={`mb-1.5 border-b pb-1 text-[11px] opacity-75 ${isMine ? 'border-black/25' : 'border-white/15'}`}>
                          <span className="font-bold">↩ {msg.replyTo.sender?.nickname}: </span>
                          <span className="truncate">{msg.replyTo.deleted ? 'Deleted message' : msg.replyTo.text}</span>
                        </div>
                      )}

                      {msg.deleted ? (
                        'Message deleted.'
                      ) : (
                        <>
                          {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                          {msg.gifUrl && (
                            <img src={msg.gifUrl} alt="GIF" referrerPolicy="no-referrer" className="mt-2 max-h-56 border border-black" />
                          )}
                          {(msg.attachments || []).map((att) =>
                            att.resourceType === 'image' ? (
                              <button key={att._id} type="button" onClick={() => setLightboxMedia(att)} className="mt-2 block overflow-hidden border border-black">
                                <img src={att.thumbnailUrl || att.url} alt={att.originalName} referrerPolicy="no-referrer" className="max-h-60 object-cover" />
                              </button>
                            ) : att.resourceType === 'video' ? (
                              <video key={att._id} src={att.url} controls playsInline className="mt-2 max-h-60 border border-black" />
                            ) : att.resourceType === 'audio' ? (
                              <audio key={att._id} src={att.url} controls className="mt-2 max-w-[240px]" />
                            ) : (
                              <a key={att._id} href={att.url} target="_blank" rel="noreferrer" className="mt-2 inline-block underline">
                                {att.originalName || 'Download attachment'}
                              </a>
                            )
                          )}
                        </>
                      )}
                    </div>

                    {Object.keys(reactionGroups).length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {Object.entries(reactionGroups).map(([emoji, count]) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleReaction(msg._id, emoji)}
                            className="border border-white/20 bg-[#1A1A1A] px-1.5 py-0.5 text-xs hover:border-[#CCFF00]"
                          >
                            {emoji} <span className="tabular-nums">{count}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {!msg.deleted && (
                      <div className="mt-1 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <button type="button" aria-label="React" onClick={() => setEmojiMenuId(emojiMenuId === msg._id ? null : msg._id)} className="px-1 text-xs text-white/50 hover:text-[#CCFF00]">
                          +😀
                        </button>
                        <button type="button" aria-label="Reply" onClick={() => setReplyTo(msg)} className="p-1 text-white/50 hover:text-[#CCFF00]">
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                        {msg.text && (
                          <button
                            type="button"
                            aria-label="Copy text"
                            onClick={() => {
                              navigator.clipboard?.writeText(msg.text);
                              toast.success('Copied.');
                            }}
                            className="p-1 text-white/50 hover:text-[#CCFF00]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isMine && (
                          <button
                            type="button"
                            aria-label="Edit message"
                            onClick={() => {
                              setEditingMsg(msg);
                              setText(msg.text);
                            }}
                            className="p-1 text-white/50 hover:text-[#FF8A00]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isAdmin && (
                          <button type="button" aria-label="Pin message" onClick={() => handlePin(msg._id)} className="p-1 text-white/50 hover:text-[#FF8A00]">
                            <Pin className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {(isMine || isAdmin) && (
                          <button type="button" aria-label="Delete message" onClick={() => handleDelete(msg._id)} className="p-1 text-white/50 hover:text-[#FF4081]">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    {emojiMenuId === msg._id && (
                      <div className="mt-1 flex gap-1 border border-white/20 bg-[#1A1A1A] p-1">
                        {REACTION_EMOJIS.map((em) => (
                          <button key={em} type="button" onClick={() => handleReaction(msg._id, em)} className="px-1 text-sm hover:scale-125">
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {typingUsers.length > 0 && (
          <div className="px-4 py-1 font-marker text-xs text-[#CCFF00]">
            {typingUsers.map((t) => t.nickname).join(', ')} typing...
          </div>
        )}

        {(replyTo || editingMsg || files.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-white/15 bg-[#181818] px-4 py-2 text-xs">
            {replyTo && (
              <span className="inline-flex items-center gap-1 border border-[#A855F7] px-2 py-1 text-[#A855F7]">
                Replying to {replyTo.sender?.nickname}
                <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply"><X className="h-3 w-3" /></button>
              </span>
            )}
            {editingMsg && (
              <span className="inline-flex items-center gap-1 border border-[#FF8A00] px-2 py-1 text-[#FF8A00]">
                Editing message
                <button type="button" onClick={() => { setEditingMsg(null); setText(''); }} aria-label="Cancel edit"><X className="h-3 w-3" /></button>
              </span>
            )}
            {files.map((f, i) => (
              <span key={`${f.name}-${i}`} className="inline-flex items-center gap-1 border border-[#CCFF00]/50 px-2 py-1">
                {f.name}
                <button type="button" onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))} aria-label="Remove attachment"><X className="h-3 w-3" /></button>
              </span>
            ))}
          </div>
        )}

        <form onSubmit={handleSend} className="flex items-center gap-2 border-t-2 border-white/15 bg-[#161616] p-3">
          <label className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-white/25 bg-[#1A1A1A] hover:border-[#CCFF00]" title="Attach file">
            <Paperclip className="h-4 w-4 text-[#CCFF00]" />
            <input type="file" multiple className="hidden" onChange={(e) => setFiles((prev) => [...prev, ...Array.from(e.target.files || [])])} />
          </label>
          <button
            type="button"
            onClick={handleVoiceToggle}
            aria-label={recording ? 'Stop recording' : 'Record voice note'}
            className={`flex h-10 w-10 shrink-0 items-center justify-center border ${
              recording ? 'border-black bg-[#FF4081] text-white' : 'border-white/25 bg-[#1A1A1A] text-[#F5F5F0]'
            }`}
          >
            {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            type="text"
            value={text}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder={settings?.chatEnabled === false && !isAdmin ? 'Chat paused by admins' : 'Drop some bakchodi... (use @nickname)'}
            disabled={settings?.chatEnabled === false && !isAdmin}
            className="min-w-0 flex-1 border-2 border-white/20 bg-[#111111] px-3.5 py-2.5 text-sm focus:border-[#CCFF00] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || (!text.trim() && !files.length)}
            aria-label="Send message"
            className="flex h-10 shrink-0 items-center gap-1.5 border-2 border-black bg-[#CCFF00] px-4 text-xs font-bold uppercase text-[#111111] brutal-shadow disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>

      {/* Member Presence Sidebar */}
      <aside className="hidden w-64 shrink-0 border-l-2 border-white/15 bg-[#141414] p-4 xl:block">
        <h2 className="font-display text-xl tracking-wider text-[#F5F5F0]">
          THE SQUAD ({members.length})
        </h2>
        <div className="mt-4 space-y-2.5">
          {members.map((m) => {
            const online = onlineUserIds.includes(String(m._id));
            return (
              <div key={m._id} className="flex items-center gap-2.5 border border-white/10 bg-[#1A1A1A] p-2">
                <Avatar user={m} size="sm" showOnline isOnline={online} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold" style={{ color: m.accentColor || '#F5F5F0' }}>
                    {m.nickname}
                  </p>
                  <p className="truncate text-[11px] text-white/50">
                    {m.customStatus || (online ? 'Online' : 'Offline')}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {lightboxMedia && (
        <Lightbox items={[lightboxMedia]} index={0} onClose={() => setLightboxMedia(null)} onNavigate={() => {}} />
      )}
    </div>
  );
}
