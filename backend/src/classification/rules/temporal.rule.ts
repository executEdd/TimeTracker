// Regla 4: WhatsApp, Outlook o Gmail heredan el cliente del evento clasificado más cercano
// dentro de ±5 min (spec §3). Solo aplica a eventos guardados: necesita a sus vecinos.
import type { WindowInput } from '../types';

export const TEMPORAL_WINDOW_MS = 5 * 60_000;

const COMMS_EXECUTABLES = new Set(['whatsapp.exe', 'outlook.exe', 'olk.exe']);
const COMMS_HOSTS = [
  'web.whatsapp.com',
  'mail.google.com',
  'outlook.office.com',
  'outlook.live.com',
];

/** Si la ventana es de mensajería o correo, que no dice de qué cliente se trata. */
export function isCommunication(window: WindowInput): boolean {
  if (COMMS_EXECUTABLES.has(window.process_name.toLowerCase())) return true;
  if (/whatsapp/i.test(window.window_title ?? '')) return true;
  if (!window.url) return false;
  try {
    const host = new URL(window.url).hostname;
    return COMMS_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

type Span = { startedAt: Date; endedAt: Date };

/** Distancia entre dos tramos: 0 si se tocan o se enciman. */
function gap(a: Span, b: Span): number {
  return Math.max(
    0,
    a.startedAt.getTime() - b.endedAt.getTime(),
    b.startedAt.getTime() - a.endedAt.getTime(),
  );
}

/** El cliente del vecino clasificado más cercano a `event`, si está dentro de ±5 min. */
export function byTemporal<T extends Span & { clientId: string | null }>(
  event: Span,
  neighbors: T[],
): string | null {
  let best: { clientId: string; distance: number } | null = null;
  for (const n of neighbors) {
    if (!n.clientId) continue;
    const distance = gap(event, n);
    if (distance <= TEMPORAL_WINDOW_MS && (!best || distance < best.distance)) {
      best = { clientId: n.clientId, distance };
    }
  }
  return best?.clientId ?? null;
}
