// Ventana sobre la página: una capa de material que crece un poco al aparecer sobre un fondo que se
// oscurece y se desenfoca, y se va por el mismo camino. Para que se vea la salida, quien la abre la
// envuelve en <AnimatePresence>. Se cierra con Escape, con la X o con el fondo. Se dibuja en <body>.
import { X } from 'lucide-react';
import { m } from 'motion/react';
import { type ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import IconButton from './IconButton';
import { base, fast } from './motion';

interface Props {
  title: string;
  onClose: () => void;
  size?: 'sm' | 'md';
  children: ReactNode;
}

const HIDDEN = { opacity: 0, y: 8, scale: 0.96 };

export default function Modal({ title, onClose, size = 'md', children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
      <m.button
        type="button"
        aria-label="Cerrar"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={fast}
        className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[3px]"
      />
      <m.div
        role="dialog"
        aria-label={title}
        initial={HIDDEN}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ ...HIDDEN, transition: fast }}
        transition={base}
        className={cx(
          'material-thick relative max-h-[90vh] w-full overflow-y-auto rounded-3xl border border-line-strong p-6',
          size === 'md' ? 'max-w-lg' : 'max-w-sm',
        )}
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="font-semibold text-[17px] tracking-[-0.015em]">{title}</h2>
          <IconButton icon={X} label="Cerrar" onClick={onClose} className="-mr-2" />
        </div>
        {children}
      </m.div>
    </div>,
    document.body,
  );
}

/** Pie de un formulario dentro de un Modal: acciones a la derecha. */
export function ModalActions({ children }: { children: ReactNode }) {
  return <div className="flex justify-end gap-2 pt-2">{children}</div>;
}
