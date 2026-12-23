import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X, ZoomIn, ZoomOut } from 'lucide-react';
import { formatShortDate } from '../utils/constants.js';

export function Lightbox({ items = [], index = 0, onClose, onNavigate, allowDownload = true }) {
  const [zoom, setZoom] = useState(1);
  const item = items[index];

  useEffect(() => {
    setZoom(1);
  }, [index]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && items.length > 1) onNavigate((index + 1) % items.length);
      if (e.key === 'ArrowLeft' && items.length > 1) onNavigate((index - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, items.length, onClose, onNavigate]);

  if (!item) return null;
  const media = item.media || item;
  const url = media.url || media.thumbnailUrl;
  const isVideo = media.resourceType === 'video' || String(media.mimeType || '').startsWith('video/');
  const caption = item.caption || media.caption || '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Media viewer"
      className="fixed inset-0 z-50 flex flex-col bg-black/95 p-4 backdrop-blur-sm md:p-6"
    >
      <div className="flex items-center justify-between gap-4 border-b border-white/15 pb-3">
        <div className="min-w-0">
          <p className="truncate font-marker text-base text-[#CCFF00] md:text-lg">
            {caption || 'Untitled Memory'}
          </p>
          <p className="text-xs text-[#F5F5F0]/60 tabular-nums">
            {index + 1} / {items.length}
            {item.createdAt || media.createdAt ? ` · ${formatShortDate(item.createdAt || media.createdAt)}` : ''}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!isVideo && (
            <>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))}
                className="flex h-10 w-10 items-center justify-center border border-white/25 bg-[#1A1A1A] text-[#F5F5F0] hover:border-[#CCFF00] hover:text-[#CCFF00]"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(3, +(z + 0.5).toFixed(1)))}
                className="flex h-10 w-10 items-center justify-center border border-white/25 bg-[#1A1A1A] text-[#F5F5F0] hover:border-[#CCFF00] hover:text-[#CCFF00]"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </>
          )}
          {allowDownload && media.allowDownload !== false && url && (
            <a
              href={url}
              download={media.originalName || 'jansevasamiti-memory'}
              target="_blank"
              rel="noreferrer"
              aria-label="Download media"
              className="flex h-10 w-10 items-center justify-center border border-white/25 bg-[#1A1A1A] text-[#F5F5F0] hover:border-[#CCFF00] hover:text-[#CCFF00]"
            >
              <Download className="h-4 w-4" />
            </a>
          )}
          <button
            type="button"
            aria-label="Close viewer"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center border-2 border-black bg-[#FF4081] text-white hover:bg-[#ff5a93]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-hidden py-4">
        {items.length > 1 && (
          <button
            type="button"
            aria-label="Previous media"
            onClick={() => onNavigate((index - 1 + items.length) % items.length)}
            className="absolute left-2 z-10 flex h-11 w-11 items-center justify-center border-2 border-black bg-[#CCFF00] text-[#111111] brutal-shadow hover:bg-[#d7ff33]"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        <div className="flex max-h-full max-w-full items-center justify-center overflow-auto">
          {isVideo ? (
            <video
              src={url}
              controls
              playsInline
              className="max-h-[78vh] max-w-full border-2 border-white/20 bg-black"
            />
          ) : (
            <img
              src={url}
              alt={caption || 'Memory photograph'}
              referrerPolicy="no-referrer"
              style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
              className="max-h-[78vh] max-w-full border-4 border-[#F5F5F0] object-contain transition-transform duration-150"
            />
          )}
        </div>

        {items.length > 1 && (
          <button
            type="button"
            aria-label="Next media"
            onClick={() => onNavigate((index + 1) % items.length)}
            className="absolute right-2 z-10 flex h-11 w-11 items-center justify-center border-2 border-black bg-[#CCFF00] text-[#111111] brutal-shadow hover:bg-[#d7ff33]"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>
    </div>
  );
}
