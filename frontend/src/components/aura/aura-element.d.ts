// Tipos de <aura-cristal>, el personaje del agente (agent/crates/session/ui/src/aura). La web lo
// carga con el alias @aura (vite.config.ts) desde main.tsx.
import type { DetailedHTMLProps, HTMLAttributes } from 'react';

export type AuraState =
  | 'idle'
  | 'hello'
  | 'listen'
  | 'think'
  | 'talk'
  | 'alert'
  | 'happy'
  | 'sleep';

export interface AuraCristalElement extends HTMLElement {
  state: AuraState;
  setState(state: AuraState): void;
  /** Reproduce un estado `ms` milisegundos y vuelve al anterior (o a `then`). */
  play(state: AuraState, ms?: number, then?: AuraState): void;
}

interface AuraCristalAttributes
  extends DetailedHTMLProps<HTMLAttributes<AuraCristalElement>, AuraCristalElement> {
  state?: AuraState;
  size?: string;
  glass?: 'clear' | 'solid';
  speed?: string;
  follow?: '';
  'no-shadow'?: '';
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'aura-cristal': AuraCristalAttributes;
    }
  }
}
