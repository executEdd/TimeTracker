// Cálculos sobre los bloques de un día.
import type { Block } from '../api/types';

// El tiempo que cuenta: el ajustado si lo hay; si no, el medido.
export const effectiveSeconds = (block: Block): number =>
  block.adjusted_seconds ?? block.measured_seconds;

// Total del día (sin descartados) y cuántos bloques siguen "Sin clasificar".
export function daySummary(blocks: Block[]): { totalSeconds: number; unclassified: number } {
  const active = blocks.filter((b) => b.status !== 'DISCARDED');
  return {
    totalSeconds: active.reduce((sum, b) => sum + effectiveSeconds(b), 0),
    unclassified: active.filter((b) => b.client_id === null).length,
  };
}

// Color de un bloque en la línea de la jornada: el de su proceso, o ámbar (--color-warn) si no
// tiene cliente.
export const colorOf = (block: Block) =>
  block.client_id === null ? 'var(--color-warn)' : block.process_color;

// Igual que la tabla: sin cliente es "Sin clasificar" y sin proceso, "Sin actividad".
export const nameOf = (block: Block) =>
  `${block.client_name ?? 'Sin clasificar'} · ${block.process_id === null ? 'Sin actividad' : block.process_name}`;
