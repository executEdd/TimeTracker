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
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={base}
          className="material fixed right-6 bottom-6 z-20 flex items-center gap-3 rounded-full border border-line-strong py-1.5 pr-5 pl-1.5"
        >
          <Aura state="happy" size={56} />
          <span className="font-medium text-sm">Día confirmado</span>
        </m.div>
      )}
    </AnimatePresence>
  );
}
