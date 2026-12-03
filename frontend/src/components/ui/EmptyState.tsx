// Estado vacío o de espera con Aura: dormida cuando no hay nada, pensando mientras carga.
import { m } from 'motion/react';
import Aura, { type AuraState } from '../aura/Aura';
import { rise } from './motion';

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

/** Mientras llega la información: Aura pensando. */
export function Loading() {
  return <EmptyState state="think" title="Cargando…" />;
}
