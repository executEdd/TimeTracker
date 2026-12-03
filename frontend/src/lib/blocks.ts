// Cálculos sobre los bloques de un día.
import type { Block } from '../api/provisional';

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
