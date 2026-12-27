import { useEffect } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';

export default function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger', // 'danger' | 'default'
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const isDanger = tone === 'danger';

  return (
    <div
      className="animate-backdrop fixed inset-0 z-[70] flex items-center justify-center bg-[#1F2421]/40 p-4"
      onClick={onCancel}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
    >
      <div
        className="animate-popup w-full max-w-sm rounded-lg border border-[#E5E2DC] bg-white p-5 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                isDanger
                  ? 'bg-[#FEF3F2] text-[#B42318]'
                  : 'bg-[#EDF3F0] text-[#1E4D3B]'
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <Info className="h-4 w-4" />
              )}
            </div>
            <div>
              <h3
                id="confirm-dialog-title"
                className="text-sm font-semibold text-[#1F2421]"
              >
                {title}
              </h3>
              <p
                id="confirm-dialog-desc"
                className="mt-1 text-xs leading-relaxed text-[#646B66]"
              >
                {message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded p-1 text-[#8B908C] hover:bg-[#F7F6F2] hover:text-[#1F2421]"
            autoFocus aria-label="Close confirmation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-[#E5E2DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F2421] transition-colors hover:bg-[#F7F6F2]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onCancel();
            }}

            className={`rounded-md px-3.5 py-1.5 text-xs font-medium text-white transition-colors ${
              isDanger
                ? 'bg-[#B42318] hover:bg-[#931C13]'
                : 'bg-[#1E4D3B] hover:bg-[#163A2C]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
