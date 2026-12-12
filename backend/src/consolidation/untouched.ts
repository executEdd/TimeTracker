// Qué bloques rehace la consolidación al llegar eventos nuevos. Sin Nest ni Prisma en tiempo de
// ejecución, para probarlo como función pura.
import type { Prisma } from '../generated/prisma/client';

/**
 * Bloques automáticos pendientes que el contador no ha tocado: los únicos que se rehacen. Un
 * reproceso o una nota no cambian el origen (no son tiempo ajustado), pero se perderían al rehacer
 * el bloque; cambiar cliente, proceso o tiempo ya lo pasa a ADJUSTED (blocks.service.ts). Uno al que
 * ya se le borró el detalle por antigüedad (retention) tampoco: perdería sus horas.
 */
export function untouchedAutoBlocks(userId: string, date: Date) {
  return {
    userId,
    date,
    origin: 'AUTO',
    status: 'PENDING',
    isRework: false,
    notes: null,
    detailPurgedAt: null,
  } satisfies Prisma.BlockWhereInput;
}
