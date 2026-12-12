// Alta de tarifas, con la misma regla que promete la web (RatesSection) y simula mock-admin.ts:
// las de un cliente no se traslapan, salvo que la nueva empiece después de la vigente sin fecha
// final: esa se cierra el día anterior.

export type RateSpan = { id: string; validFrom: Date; validTo: Date | null };

export type RatePlan =
  | { conflict: true }
  | { conflict: false; close?: { id: string; validTo: Date } };

const DAY_MS = 86_400_000;
const END = new Date('9999-12-31T00:00:00Z');

/** Qué hacer con las tarifas del cliente (`existing`) al dar de alta una de `from` a `to`. */
export function planNewRate(existing: RateSpan[], from: Date, to: Date | null): RatePlan {
  const open = existing.find((r) => r.validTo === null && r.validFrom < from);
  const overlaps = existing.some(
    (r) => r !== open && r.validFrom <= (to ?? END) && from <= (r.validTo ?? END),
  );
  if (overlaps) return { conflict: true };
  if (!open) return { conflict: false };
  return { conflict: false, close: { id: open.id, validTo: new Date(from.getTime() - DAY_MS) } };
}
