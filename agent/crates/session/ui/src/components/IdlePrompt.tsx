// Aviso de inactividad (ventana `idle`, abajo a la derecha): Aura se asoma desde el borde de la
// pantalla en alerta y, ya afuera, pregunta "¿Sigues ahí?" en una burbuja de diálogo. Un clic en
// ella o en Aura responde que sí: la burbuja se cierra, Aura vuelve a esconderse y se abre el
// panel de la bandeja, donde Aura aparece dormida (el estado sigue en `idle`/`locked`) y despierta
// sola cuando el ciclo de captura vuelve a `active`. Si el usuario vuelve a usar la computadora
// sin hacer clic, el agente cierra el aviso solo.
// Al volver, el panel pregunta qué hacer con el tiempo inactivo (`IdleQuestion.tsx`, D2.6).
// La misma burbuja pregunta "¿Sigues en la reunión?" cuando el usuario vuelve a usar la
// computadora durante una reunión o llamada; el clic abre el panel con los botones para responder.
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { m } from 'motion/react';
import { useEffect, useState } from 'react';
import { commands } from '../bindings';
import { stillThereLabel } from './ExternalActivity';

// Un clic con el mouse no deja contorno de foco; con el teclado sí se ve.
const noFocusOnClick = (e: { preventDefault: () => void }) => e.preventDefault();

export default function IdlePrompt() {
  const [leaving, setLeaving] = useState(false);
  const [question, setQuestion] = useState('¿Sigues ahí?');

  // Durante una reunión o llamada en curso, la pregunta es si sigue en ella.
  useEffect(() => {
    if (!isTauri()) return;
    commands.currentExternal().then((running) => {
      if (running?.back_since_ms != null) setQuestion(stillThereLabel[running.kind]);
    });
  }, []);

  // Cuando Aura terminó de esconderse: abre el panel de la bandeja y cierra este aviso.
  const onAuraDone = async () => {
    if (!leaving || !isTauri()) return;
    await commands.openPanel();
    await getCurrentWindow().close();
  };

  return (
    <button
      type="button"
      aria-label={
        question === '¿Sigues ahí?'
          ? '¿Sigues ahí? Sí, aquí estoy'
          : `${question} Abrir el panel para responder`
      }
      onMouseDown={noFocusOnClick}
      onClick={() => setLeaving(true)}
      className="flex h-screen w-full cursor-pointer select-none items-end justify-end focus-visible:outline-none"
    >
      {/* Burbuja: aparece cuando Aura ya salió, creciendo desde la cola que apunta hacia ella. */}
      <m.div
        role="status"
        initial={{ opacity: 0, scale: 0.6 }}
        animate={leaving ? { opacity: 0, scale: 0.6 } : { opacity: 1, scale: 1 }}
        transition={{
          type: 'spring',
          bounce: 0,
          duration: leaving ? 0.2 : 0.35,
          delay: leaving ? 0 : 0.55,
        }}
        style={{ transformOrigin: '100% 100%' }}
        className="relative mb-20 rounded-2xl bg-ink px-4 py-2.5 font-medium text-[15px] text-surface shadow-lg shadow-black/30"
      >
        {question}
        <span
          aria-hidden
          className="absolute -right-1 bottom-3 size-3 rotate-45 rounded-[2px] bg-ink"
        />
      </m.div>

      {/* Aura entra desde el borde de la pantalla y se va por el mismo lado. */}
      <m.div
        initial={{ x: '110%' }}
        animate={{ x: leaving ? '110%' : 0 }}
        transition={{
          type: 'spring',
          bounce: 0,
          duration: leaving ? 0.45 : 0.6,
          delay: leaving ? 0.12 : 0,
        }}
        onAnimationComplete={onAuraDone}
        className="shrink-0"
      >
        <aura-cristal state="alert" size="120px" />
      </m.div>
    </button>
  );
}
