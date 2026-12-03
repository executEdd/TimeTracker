// Aviso de inactividad (ventana `idle`, abajo a la derecha): "¿Sigues ahí?" con el personaje en
// alerta. Entra deslizándose desde el borde de la pantalla y se va igual al pulsar "Aquí estoy".
// Si el usuario vuelve a usar la computadora, el agente lo cierra solo.
// Pendiente (D2.6): preguntar qué hacer con el tiempo inactivo (descartar, mantener o reasignar).
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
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
  const onDone = () => {
    if (leaving && isTauri()) getCurrentWindow().close();
  };

  return (
    // Se anuncia sin quitar el foco: es un aviso, no un diálogo que haya que responder.
    <m.aside
      role="status"
      initial={{ x: '110%', opacity: 0 }}
      animate={leaving ? { x: '110%', opacity: 0 } : { x: 0, opacity: 1 }}
      transition={{ duration: leaving ? 0.35 : 0.6, ease }}
      onAnimationComplete={onDone}
      className="ml-auto flex h-[88px] w-[360px] select-none items-center gap-3 rounded-2xl border border-white/8 bg-surface p-4 text-ink text-sm"
    >
      {/* El dibujo ocupa ~60 % de su caja: 64 px se ve del alto del texto y sobra 4 px por lado. */}
      <aura-cristal state="alert" size="64px" no-shadow="" className="-my-1 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">¿Sigues ahí?</p>
        <p className="mt-0.5 text-ink-3 text-xs">Sin actividad hace {IDLE_MINUTES} minutos</p>
      </div>
      <button
        type="button"
        onMouseDown={noFocusOnClick}
        onClick={() => setLeaving(true)}
        className="h-8 shrink-0 rounded-lg bg-ink px-3 font-medium text-surface text-xs transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-accent"
      >
        Aquí estoy
      </button>
    </m.aside>
  );
}
