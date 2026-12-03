// Ventana sobre la página: aparece subiendo unos píxeles sobre un fondo oscurecido. Se cierra con
// Escape, con la X o con el fondo. Se dibuja en <body>.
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
        transition={fast}
        className="absolute inset-0 cursor-default bg-black/60"
      />
      <m.div
        role="dialog"
        aria-label={title}
        initial={{ opacity: 0, y: 8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={base}
        className={cx(
          'relative max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl shadow-black/40',
          size === 'md' ? 'max-w-lg' : 'max-w-sm',
        )}
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="font-medium text-base">{title}</h2>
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
