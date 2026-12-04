// Forma de un bloque en la API (la que usa la web en Mi día).
import type { Prisma } from '../generated/prisma/client';

export const blockInclude = {
  client: { select: { name: true } },
  process: { select: { name: true, color: true } },
} as const;

export type BlockWithNames = Prisma.BlockGetPayload<{ include: typeof blockInclude }>;

export const UNCLASSIFIED_COLOR = '#94a3b8';

export function toBlockDto(b: BlockWithNames) {
  return {
    id: b.id,
    user_id: b.userId,
    date: b.date.toISOString().slice(0, 10),
    client_id: b.clientId,
    client_name: b.client?.name ?? null,
    process_id: b.processId,
    process_name: b.process?.name ?? 'Sin proceso',
    process_color: b.process?.color ?? UNCLASSIFIED_COLOR,
    measured_seconds: b.measuredSeconds,
    adjusted_seconds: b.adjustedSeconds,
    adjust_reason: b.adjustReason,
    origin: b.origin,
    status: b.status,
    tools: b.tools,
    notes: b.notes,
    is_rework: b.isRework,
    rework_cause: b.reworkCause,
  };
}

/** El tiempo que vale del bloque: el ajustado si lo hay. */
export const effectiveSeconds = (b: { measuredSeconds: number; adjustedSeconds: number | null }) =>
  b.adjustedSeconds ?? b.measuredSeconds;
