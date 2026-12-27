import {Overlay, Sheet} from './UI';
import useDialog from './useDialog';
import { X } from 'lucide-react';

export default function Modal({ isOpen, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) {
  const ref = useDialog(isOpen, onClose);


  return (
    <Overlay open={isOpen}><div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C2923]/40 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      ref={ref} tabIndex={-1} aria-modal="true"
      aria-labelledby="modal-title"
    >
      <Sheet
        className={`w-full ${maxWidth} max-h-[92vh] overflow-y-auto rounded-t-lg border border-[#DDE3D9] bg-white shadow-lg sm:rounded-lg`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[#E9EDE6] bg-white px-5 py-4">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-[#1C2923]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#646B66]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#646B66] transition-colors hover:bg-[#F5F6F1] hover:text-[#1C2923]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </Sheet>
    </div></Overlay>
  );
}
