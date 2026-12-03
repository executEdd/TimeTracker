// Una sola curva y pocas duraciones para toda la web (las mismas del panel del agente).
export const ease = [0.22, 1, 0.36, 1] as const;
export const fast = { duration: 0.15, ease };
export const base = { duration: 0.3, ease };

/** Entrada de una página o un bloque: fundido y 8 px de subida. */
export const rise = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: base,
};
