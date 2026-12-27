import { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Modal({ isOpen, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="animate-backdrop fixed inset-0 z-50 flex items-end justify-center bg-[#1F2421]/40 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`animate-popup w-full ${maxWidth} max-h-[92vh] overflow-y-auto rounded-t-xl border border-[#E5E2DC] bg-white shadow-lg sm:rounded-lg`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[#ECEAE4] bg-white px-5 py-4">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-[#1F2421]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#646B66]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#646B66] transition-colors hover:bg-[#F7F6F2] hover:text-[#1F2421]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
