import {Button} from './UI';
import {Overlay, Sheet} from './UI';
import useDialog from './useDialog';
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
  const ref = useDialog(isOpen, onCancel);


  const isDanger = tone === 'danger';

  return (
    <Overlay open={isOpen}><div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1C2923]/40 p-4"
      onClick={onCancel}
      role="alertdialog"
      ref={ref} tabIndex={-1} aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
    >
      <Sheet
        className="w-full max-w-sm rounded-lg border border-[#DDE3D9] bg-white p-5 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                isDanger
                  ? 'bg-[#FEF3F2] text-[#B42318]'
                  : 'bg-[#EDF4E8] text-[#214F38]'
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
                className="text-sm font-semibold text-[#1C2923]"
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
          <Button
            type="button"
            onClick={onCancel}
            className="rounded p-1 text-[#8B908C] hover:bg-[#F5F6F1] hover:text-[#1C2923]"
            aria-label="Close confirmation"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <Button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-[#DDE3D9] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1C2923] transition-colors hover:bg-[#F5F6F1]"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            onClick={() => {
              onConfirm();
              onCancel();
            }}

            className={`rounded-md px-3.5 py-1.5 text-xs font-medium text-white transition-colors ${
              isDanger
                ? 'bg-[#B42318] hover:bg-[#931C13]'
                : 'bg-[#214F38] hover:bg-[#102C24]'
            }`}
          >
            {confirmLabel}
          </Button>
        </div>
      </Sheet>
    </div></Overlay>
  );
}
