// Ventana sobre la página, con fondo oscuro. Se cierra con Escape o con el fondo. Se dibuja en
// <body>, porque el desenfoque del panel atrapa a los elementos fixed que tiene dentro.
import { type ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export default function Modal({ title, onClose, children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Cerrar"
        onClick={onClose}
        className="absolute inset-0 bg-[#0f172a]/20 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-label={title}
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[20px] border border-white/70 bg-white/85 p-6 shadow-[0_16px_48px_rgba(15,23,42,0.12)] backdrop-blur-xl"
      >
        <h2 className="mb-4 text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
