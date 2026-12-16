// Confirmación de "Cerrar TimeTracker" dentro del panel: al cerrar, el agente deja de registrar
// hasta que se vuelva a abrir y cierra la sesión (la de la web también), así la cuenta queda libre
// para otra sesión de Windows.
import { m } from 'motion/react';
import { useState } from 'react';

const noFocusOnClick = (e: { preventDefault: () => void }) => e.preventDefault();

export default function QuitConfirm({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [closing, setClosing] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <div className="surface-edge rounded-2xl border border-white/6 bg-raised px-4 py-3 text-center">
        <p className="font-semibold">¿Cerrar TimeTracker?</p>
        <p className="mt-1 text-ink-3 text-xs">
          Dejaré de registrar tu tiempo y cerraré tu sesión, aquí y en la web. Lo que llevas hoy ya
          está guardado.
        </p>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onMouseDown={noFocusOnClick}
          onClick={onCancel}
          disabled={closing}
          className="h-9 rounded-full text-ink-2 transition hover:bg-white/5 hover:text-ink enabled:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
        >
          Volver
        </button>
        <m.button
          type="button"
          onMouseDown={noFocusOnClick}
          whileTap={{ scale: 0.97 }}
          disabled={closing}
          onClick={() => {
            setClosing(true);
            onConfirm();
          }}
          className="h-9 rounded-full bg-red-500/90 font-medium text-white transition-colors hover:bg-red-500 focus-visible:outline-2 focus-visible:outline-red-400 focus-visible:outline-offset-2 disabled:opacity-60"
        >
          {closing ? 'Cerrando…' : 'Cerrar'}
        </m.button>
      </div>
    </div>
  );
}
