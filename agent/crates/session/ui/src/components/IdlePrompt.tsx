// Aviso de inactividad (ventana `idle`, abajo a la derecha): "¿Sigues ahí?" con el personaje en
// alerta. Entra deslizándose desde el borde de la pantalla; se va igual al pulsar "Aquí estoy" o
// la X. Si el usuario vuelve a usar la computadora, el agente lo cierra solo.
// Pendiente (D2.6): preguntar qué hacer con el tiempo inactivo (descartar, mantener o reasignar).
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { X } from 'lucide-react';
import { m } from 'motion/react';
import { useState } from 'react';

const ease = [0.22, 1, 0.36, 1] as const;

// TODO(D2.4): el umbral sale de config.json; mientras tanto, el valor por defecto.
const IDLE_MINUTES = 5;

// Un clic con el mouse no deja contorno de foco; con el teclado sí se ve.
const noFocusOnClick = (e: { preventDefault: () => void }) => e.preventDefault();

export default function IdlePrompt() {
  const [leaving, setLeaving] = useState(false);

  // Sale por donde entró y luego cierra la ventana.
  const dismiss = () => setLeaving(true);
  const onDone = () => {
    if (leaving && isTauri()) getCurrentWindow().close();
  };

  return (
    <m.aside
      role="alertdialog"
      aria-label="¿Sigues ahí?"
      initial={{ x: '110%', opacity: 0 }}
      animate={leaving ? { x: '110%', opacity: 0 } : { x: 0, opacity: 1 }}
      transition={{ duration: leaving ? 0.35 : 0.6, ease }}
      onAnimationComplete={onDone}
      className="ml-auto flex h-[104px] w-[340px] select-none items-center gap-3 rounded-2xl border border-white/8 bg-surface py-3 pr-3 pl-2 text-ink text-sm"
    >
      <aura-cristal state="alert" size="80px" no-shadow="" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-base">¿Sigues ahí?</p>
        <p className="mt-0.5 text-ink-3 text-xs">
          Sin actividad hace {IDLE_MINUTES} minutos
        </p>
        <button
          type="button"
          onMouseDown={noFocusOnClick}
          onClick={dismiss}
          className="mt-2 rounded-lg bg-raised px-3 py-1.5 text-xs transition-colors hover:bg-raised-hover focus-visible:outline-2 focus-visible:outline-accent"
        >
          Aquí estoy
        </button>
      </div>
      <button
        type="button"
        onMouseDown={noFocusOnClick}
        onClick={dismiss}
        aria-label="Cerrar aviso"
        className="self-start rounded-md p-1 text-ink-3 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
      >
        <X size={16} strokeWidth={1.75} />
      </button>
    </m.aside>
  );
}
