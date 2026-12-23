import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ChaosLoader, EmptyStateBox, TapeStrip } from '../components/Stickers.jsx';
import { Lightbox } from '../components/Lightbox.jsx';
import { isAdminRole } from '../utils/constants.js';

export function HomePage() {
  const { user, settings } = useAuth();
  const [memories, setMemories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lightboxIdx, setLightboxIdx] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.get('/home');
        if (active) setMemories(res.data?.data || []);
      } catch (err) {
        if (active) setError(getApiErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <ChaosLoader label="Developing Polaroids..." />;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-12">
      <header className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-marker text-sm text-[#FF4081]">
            {settings?.heroSubtitle || 'Official Headquarters of Chaos.'}
          </p>
          <h1 className="mt-1 font-display text-5xl tracking-wide text-[#F5F5F0] glitch-text md:text-6xl">
            THE MEMORY WALL
          </h1>
        </div>
        {isAdminRole(user?.role) && (
          <Link
            to="/admin?tab=home"
            className="inline-flex w-fit items-center gap-2 border-2 border-black bg-[#CCFF00] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#111111] brutal-shadow hover:-translate-y-0.5 transition-transform"
          >
            <Plus className="h-4 w-4" />
            Manage Wall
          </Link>
        )}
      </header>

      {error && (
        <div role="alert" className="mb-8 border-2 border-[#FF4081] bg-[#FF4081]/15 p-4 text-sm text-[#FF99BA]">
          {error}
        </div>
      )}

      {memories.length === 0 ? (
        <EmptyStateBox
          title="EMPTY ARCHIVE"
          message={settings?.emptyStates?.home || "The lore hasn't been uploaded yet."}
          action={
            isAdminRole(user?.role) ? (
              <Link
                to="/admin?tab=home"
                className="inline-flex items-center gap-2 border-2 border-black bg-[#CCFF00] px-5 py-2.5 font-display text-lg text-[#111111] brutal-shadow"
              >
                Upload First Memory
              </Link>
            ) : null
          }
        />
      ) : (
        <div className="columns-1 gap-8 space-y-8 sm:columns-2 lg:columns-3">
          {memories.map((memory, idx) => {
            const imgUrl = memory.media?.url || memory.media?.thumbnailUrl;
            const rot = Number(memory.rotation) || (idx % 2 === 0 ? -2.5 : 2.2);
            return (
              <motion.figure
                key={memory._id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.35) }}
                style={{ rotate: `${rot}deg` }}
                whileHover={{ rotate: 0, scale: 1.03, zIndex: 20 }}
                className="group relative break-inside-avoid border-2 border-black bg-[#F5F5F0] p-3 pb-5 text-[#111111] brutal-shadow transition-shadow hover:brutal-shadow-lime"
              >
                <TapeStrip
                  color={memory.tapeColor || (idx % 3 === 0 ? '#CCFF00' : idx % 3 === 1 ? '#FF4081' : '#FF8A00')}
                  className="absolute -top-3 left-1/2 -translate-x-1/2"
                />
                {memory.sticker && (
                  <span className="pointer-events-none absolute -right-2 -top-2 z-10 border-2 border-black bg-[#A855F7] px-2 py-0.5 font-display text-[11px] tracking-wider text-white rotate-6">
                    {memory.sticker}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxIdx(idx)}
                  className="block w-full overflow-hidden border-2 border-black bg-zinc-900"
                >
                  <img
                    src={imgUrl}
                    alt={memory.caption}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </button>
                <figcaption className="mt-3 px-1">
                  <p className="font-marker text-lg leading-snug text-[#111111]">{memory.caption}</p>
                  {memory.note && <p className="mt-1 text-xs font-medium text-zinc-600">{memory.note}</p>}
                </figcaption>
              </motion.figure>
            );
          })}
        </div>
      )}

      {lightboxIdx !== null && (
        <Lightbox
          items={memories}
          index={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
          onNavigate={setLightboxIdx}
        />
      )}
    </div>
  );
}
