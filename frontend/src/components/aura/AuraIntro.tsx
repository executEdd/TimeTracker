// Presentación de Conti antes de los primeros pasos, como la del panel del agente: grande y al centro,
// pasa por sus estados y luego sube y deja lugar al contenido. Un clic o una tecla la saltan.
import { m } from 'motion/react';
import { useEffect, useState } from 'react';
import { ease } from '../ui/motion';
import Aura, { type AuraState } from './Aura';

const STATES: [AuraState, number][] = [
  ['hello', 0],
  ['listen', 1100],
  ['think', 1900],
  ['happy', 2800],
];
const LENGTH_MS = 3900;

export default function AuraIntro({ onDone }: { onDone: () => void }) {
  const [state, setState] = useState<AuraState>('hello');

  useEffect(() => {
    const timers = STATES.map(([next, at]) => setTimeout(() => setState(next), at));
    timers.push(setTimeout(onDone, LENGTH_MS));
    window.addEventListener('keydown', onDone);
    window.addEventListener('pointerdown', onDone);
    return () => {
      for (const timer of timers) clearTimeout(timer);
      window.removeEventListener('keydown', onDone);
      window.removeEventListener('pointerdown', onDone);
    };
  }, [onDone]);

  return (
    <m.div
      aria-hidden
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ y: '-38vh', scale: 0.4, opacity: 0 }}
      transition={{ duration: 0.8, ease }}
      className="pointer-events-none fixed inset-0 z-10 grid place-items-center"
    >
      <Aura state={state} size={260} shadow />
    </m.div>
  );
}
