import {AnimatePresence,motion,useReducedMotion} from 'framer-motion';
import { useEffect } from 'react';
import { AlertCircle, X } from 'lucide-react';

export default function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDismiss, 3400);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  const reduced=useReducedMotion();

  const isError = toast?.type === 'error';

  return (
    <AnimatePresence>{toast && <motion.div key={toast.message} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:6}} className="fixed bottom-20 left-1/2 z-[80] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 lg:bottom-6">
      <div
        className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm font-medium shadow-md ${
          isError
            ? 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]'
            : 'border-[#C9DDD4] bg-[#214F38] text-white'
        }`}
        role="status"
      >
        {isError ? (
          <AlertCircle className="h-4 w-4 shrink-0" />
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" stroke="#D2EE99" strokeWidth="2" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="10"/><motion.path d="M7 12l3 3 7-7" initial={reduced?false:{pathLength:0}} animate={{pathLength:1}} transition={{duration:.32}}/>
          </svg>
        )}
        <span className="flex-1">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded p-0.5 opacity-75 hover:opacity-100"
          aria-label="Dismiss notification"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.div>}</AnimatePresence>
  );
}
