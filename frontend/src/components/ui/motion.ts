// Cómo se mueve la web. Todo lo que responde al usuario va con un resorte sin rebote
// (amortiguamiento crítico): llega sin pasarse y, si se interrumpe a medio camino, sigue desde donde
// va en lugar de saltar. El rebote solo tendría sentido tras un gesto con impulso (lanzar algo), y
// aquí no hay. La curva `ease` queda para lo que no se interrumpe (revelar una barra al cargar).
export const ease = [0.22, 1, 0.36, 1] as const;
export const fast = { type: 'spring', bounce: 0, duration: 0.25 } as const;
export const base = { type: 'spring', bounce: 0, duration: 0.4 } as const;

/** Entrada de una página o un bloque: fundido y 8 px de subida. */
export const rise = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: base,
};

/**
 * Conti es una sola en la bienvenida y el login: entre pasos y entre las dos pantallas viaja con
 * este `layoutId` y este resorte, en lugar de desaparecer en un lado y aparecer en el otro.
 */
export const CONTI_LAYOUT = 'conti';
export const flight = { type: 'spring', bounce: 0, duration: 0.7 } as const;
