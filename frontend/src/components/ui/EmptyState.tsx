// Aura, la mascota, en los estados de espera: dormida cuando no hay nada que mostrar y pensando
// mientras llega la información.
import { AnimatePresence, m } from 'motion/react';
import type { ReactNode } from 'react';
import Aura, { type AuraState } from '../aura/Aura';
import { base, rise } from './motion';

interface Props {
  title: string;
  hint?: string;
  state?: AuraState;
}

export default function EmptyState({ title, hint, state = 'sleep' }: Props) {
  return (
    <m.div {...rise} className="flex flex-col items-center gap-3 py-16 text-center">
      <Aura state={state} size={88} />
      <p className="text-ink-2 text-sm">{title}</p>
      {hint && <p className="max-w-sm text-ink-3 text-xs">{hint}</p>}
    </m.div>
  );
}

// Si la información llega antes de esto, Aura no alcanza a aparecer y no hay parpadeo.
const SHOW_AFTER = 0.2;

/** Mientras llega la información: Aura pensando, con lo que está haciendo en sus palabras. */
export function Loading({ message = 'Un momento' }: { message?: string }) {
  return (
    <m.div
      role="status"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...base, delay: SHOW_AFTER }}
      exit={{ opacity: 0, y: -12, scale: 0.94, transition: { ...base, delay: 0 } }}
      className="flex min-h-80 flex-col items-center justify-center gap-4 text-center"
    >
      <Aura state="think" size={120} shadow />
      <p className="text-ink-2 text-sm">
        {message}
        <Dots />
      </p>
    </m.div>
  );
}

/**
 * Aura mientras carga y, cuando llega la información, el relevo: Aura se despide (sube un poco,
 * se achica y se desvanece) y solo entonces entra el contenido desde abajo.
 */
export function Reveal({
  loading,
  message,
  children,
}: {
  loading: boolean;
  message?: string;
  children: ReactNode;
}) {
  return (
    <AnimatePresence mode="wait">
      {loading ? (
        <Loading key="loading" message={message} />
      ) : (
        <m.div key="content" {...rise}>
          {children}
        </m.div>
      )}
    </AnimatePresence>
  );
}

/** Tres puntos que saltan uno tras otro, como quien está pensando. */
function Dots() {
  return (
    <span aria-hidden className="ml-0.5 inline-flex gap-0.5">
      {[0, 1, 2].map((i) => (
        <m.span
          key={i}
          className="text-accent"
          animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.2, ease: 'easeInOut', repeat: Infinity, delay: i * 0.18 }}
        >
          .
        </m.span>
      ))}
    </span>
  );
}
