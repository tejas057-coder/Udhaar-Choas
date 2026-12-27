import { useEffect, useRef } from 'react';

export default function useDialog(isOpen, dismiss) {
  const ref = useRef(null);
  const close = useRef(dismiss);
  close.current = dismiss;
  useEffect(() => {
    if (!isOpen) return;
    const dialog = ref.current;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!dialog.contains(previous)) dialog.focus();
    function onKey(event) {
      if (event.key === 'Escape') close.current();
      if (event.key !== 'Tab') return;
      const elements = Array.from(dialog.querySelectorAll('button,input,select,textarea,a[href],summary'))
        .filter(el => !el.disabled && el.getClientRects().length);
      const first = elements[0], last = elements.at(-1);
      if (document.activeElement === (event.shiftKey ? first : last) ||
          document.activeElement === dialog || !dialog.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [isOpen]);
  return ref;
}
