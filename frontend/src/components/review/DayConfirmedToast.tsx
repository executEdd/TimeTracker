// Aviso breve al confirmar el día: Aura celebra abajo a la derecha y se va sola.
import { AnimatePresence, m } from 'motion/react';
import { useEffect } from 'react';
import Aura from '../aura/Aura';
import { base } from '../ui/motion';

export default function DayConfirmedToast({ show, onDone }: { show: boolean; onDone: () => void }) {
  useEffect(() => {
    if (!show) return;
    const timer = setTimeout(onDone, 2800);
    return () => clearTimeout(timer);
  }, [show, onDone]);

  return (
    <AnimatePresence>
      {show && (
        <m.div
          role="status"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={base}
          className="fixed right-6 bottom-6 z-20 flex items-center gap-3 rounded-2xl border border-line bg-surface py-2 pr-5 pl-2 shadow-2xl shadow-black/40"
        >
          <Aura state="happy" size={56} />
          <span className="text-sm">Día confirmado</span>
        </m.div>
      )}
    </AnimatePresence>
  );
}
