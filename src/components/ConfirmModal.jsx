export function ConfirmModal({ open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = true, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md border-2 border-[#F5F5F0] bg-[#1A1A1A] p-6 brutal-shadow-pink">
        <h3 className="font-display text-2xl tracking-wide text-[#F5F5F0]">{title}</h3>
        <p className="mt-2 text-sm text-[#F5F5F0]/80">{message}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="border-2 border-[#F5F5F0]/30 bg-transparent px-4 py-2 text-sm font-semibold text-[#F5F5F0] hover:border-[#F5F5F0]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`border-2 border-black px-5 py-2 text-sm font-bold text-[#111111] brutal-shadow ${
              danger ? 'bg-[#FF4081] text-white' : 'bg-[#CCFF00] text-[#111111]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
