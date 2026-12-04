// Aura, el personaje del agente, en la web. Se usa en momentos puntuales (login, estados vacíos,
// cargando, al confirmar el día); el resto de la interfaz queda sobria. El componente web se
// registra en main.tsx; en las pruebas (Node) solo se genera la etiqueta.
import type { Ref } from 'react';
import type { AuraCristalElement, AuraState } from './aura-element';

interface Props {
  state?: AuraState;
  size?: number;
  /** Los ojos siguen el cursor (solo en reposo o escuchando). */
  follow?: boolean;
  shadow?: boolean;
  className?: string;
  ref?: Ref<AuraCristalElement>;
}

export type { AuraCristalElement, AuraState };

export default function Aura({ state = 'idle', size = 96, follow, shadow, className, ref }: Props) {
  return (
    <aura-cristal
      ref={ref}
      state={state}
      size={`${size}px`}
      follow={follow ? '' : undefined}
      no-shadow={shadow ? undefined : ''}
      className={className}
    />
  );
}
