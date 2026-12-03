// Aviso de inactividad (ventana `idle`, abajo a la derecha): Aura se asoma desde el borde de la
// pantalla en alerta y, ya afuera, pregunta "¿Sigues ahí?" en una burbuja de diálogo. Un clic en
// ella o en Aura responde que sí: la burbuja se cierra y Aura vuelve a esconderse. Si el usuario
// vuelve a usar la computadora, el agente cierra el aviso solo.
// Pendiente (D2.6): preguntar qué hacer con el tiempo inactivo (descartar, mantener o reasignar).
//
// REGLA DEL CLIC (D2.6, ver docs/tareas/dev2-agente-app.md): al responder, además de cerrar esta
// ventana hay que abrir el panel de la bandeja. Ahí Aura aparece dormida (el estado sigue en
// `idle`/`locked`) y despierta sola cuando el ciclo de captura vuelve a `active`. Falta el
// comando de Rust que abre el panel (p. ej. `commands.openPanel()` → `tray::show_panel`).
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { m } from 'motion/react';
import { useState } from 'react';

const ease = [0.22, 1, 0.36, 1] as const;

// Un clic con el mouse no deja contorno de foco; con el teclado sí se ve.
const noFocusOnClick = (e: { preventDefault: () => void }) => e.preventDefault();

export default function IdlePrompt() {
  const [leaving, setLeaving] = useState(false);

  // Cuando Aura terminó de esconderse, se cierra la ventana.
  const onAuraDone = () => {
    // TODO(D2.6): abrir el panel de la bandeja antes de cerrar (ver la regla del clic, arriba).
    if (leaving && isTauri()) getCurrentWindow().close();
  };

  return (
    <button
      type="button"
      aria-label="¿Sigues ahí? Sí, aquí estoy"
      onMouseDown={noFocusOnClick}
      onClick={() => setLeaving(true)}
      className="flex h-screen w-full cursor-pointer select-none items-end justify-end focus-visible:outline-none"
    >
      {/* Burbuja: aparece cuando Aura ya salió, creciendo desde la cola que apunta hacia ella. */}
      <m.div
        role="status"
        initial={{ opacity: 0, scale: 0.6 }}
        animate={leaving ? { opacity: 0, scale: 0.6 } : { opacity: 1, scale: 1 }}
        transition={{ duration: leaving ? 0.2 : 0.35, delay: leaving ? 0 : 0.55, ease }}
        style={{ transformOrigin: '100% 100%' }}
        className="relative mb-20 rounded-2xl bg-ink px-4 py-2.5 font-medium text-[15px] text-surface shadow-lg shadow-black/30"
      >
        ¿Sigues ahí?
        <span
          aria-hidden
          className="absolute -right-1 bottom-3 size-3 rotate-45 rounded-[2px] bg-ink"
        />
      </m.div>

      {/* Aura entra desde el borde de la pantalla y se va por el mismo lado. */}
      <m.div
        initial={{ x: '110%' }}
        animate={{ x: leaving ? '110%' : 0 }}
        transition={{ duration: leaving ? 0.45 : 0.6, delay: leaving ? 0.12 : 0, ease }}
        onAnimationComplete={onAuraDone}
        className="shrink-0"
      >
        <aura-cristal state="alert" size="120px" />
      </m.div>
    </button>
  );
}
