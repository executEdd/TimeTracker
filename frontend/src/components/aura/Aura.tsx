// Aura, el personaje del agente, en la web. Se usa en momentos puntuales (login, estados vacíos,
// cargando, al confirmar el día); el resto de la interfaz queda sobria. El componente web se
// registra en main.tsx; en las pruebas (Node) solo se genera la etiqueta.
import type { Ref } from 'react';
import type { AuraCristalElement, AuraState } from './aura-element';

interface Props {
  state?: AuraState;
  size?: number | string;
  /** Los ojos siguen el cursor (solo en reposo o escuchando). */
  follow?: boolean;
  shadow?: boolean;
  /** Hacia dónde mira, de -1 a 1 en cada eje (gana a `follow`). */
  look?: readonly [number, number] | null;
  /** Ojos cerrados, o uno cerrado y el otro asomándose (gana a la forma del estado). */
  eyes?: 'closed' | 'peek' | null;
  /** Grados que gira el cuerpo (negativo: hacia su izquierda). */
  turn?: number;
  /** Sin el crecimiento al aparecer: cuando llega volando desde otra pantalla. */
  noAppear?: boolean;
  className?: string;
  ref?: Ref<AuraCristalElement>;
}

export type { AuraCristalElement, AuraState };

export default function Aura({
  state = 'idle',
  size = 96,
  follow,
  shadow,
  look,
  eyes,
  turn,
  noAppear,
  className,
  ref,
}: Props) {
  return (
    <aura-cristal
      ref={ref}
      state={state}
      size={typeof size === 'number' ? `${size}px` : size}
      follow={follow ? '' : undefined}
      no-shadow={shadow ? undefined : ''}
      look={look ? `${look[0].toFixed(2)} ${look[1].toFixed(2)}` : undefined}
      eyes={eyes ?? undefined}
      turn={turn ? String(Math.round(turn * 10) / 10) : undefined}
      no-appear={noAppear ? '' : undefined}
      className={className}
    />
  );
}
