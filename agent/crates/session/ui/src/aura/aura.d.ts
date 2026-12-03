// Tipos del personaje <aura-cristal> (aura-cristal.js es JavaScript sin tipos).
import type { DetailedHTMLProps, HTMLAttributes } from 'react';

export type AuraState = 'idle' | 'hello' | 'listen' | 'think' | 'talk' | 'alert' | 'happy' | 'sleep';

export interface AuraCristalElement extends HTMLElement {
  state: AuraState;
  setState(state: AuraState): void;
  /** Reproduce un estado `ms` milisegundos y vuelve al anterior (o a `then`). */
  play(state: AuraState, ms?: number, then?: AuraState): void;
}

interface AuraCristalAttributes extends DetailedHTMLProps<HTMLAttributes<AuraCristalElement>, AuraCristalElement> {
  state?: AuraState;
  size?: string;
  background?: string;
  radius?: string;
  glass?: 'clear' | 'solid';
  speed?: string;
  /** Presente (`""`): los ojos siguen el cursor. */
  follow?: '';
  /** Presente (`""`): sin sombra en el piso. */
  'no-shadow'?: '';
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'aura-cristal': AuraCristalAttributes;
    }
  }
}
