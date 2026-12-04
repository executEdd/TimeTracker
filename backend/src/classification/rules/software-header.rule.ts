// Regla 2: el título de la ventana (encabezado de Aspel o del portal) trae la empresa de Aspel
// o el RFC del cliente, p. ej. "Aspel NOI 11.0 - Empresa 04 - BS ECOLOGICO SA DE CV". Si el
// título trae las claves de dos clientes, no se adivina.
import { hasPhrase, uniqueBest, words } from '../text';
import type { ClientHints, WindowInput } from '../types';

export function bySoftwareHeader(window: WindowInput, clients: ClientHints[]): ClientHints | null {
  const title = words(`${window.window_title ?? ''} ${window.tab_title ?? ''}`);
  if (title.length === 0) return null;
  return uniqueBest(
    clients
      .filter(
        (c) =>
          c.aspelCompanies.some((company) => hasPhrase(title, company)) ||
          (!!c.rfc && hasPhrase(title, c.rfc)),
      )
      .map((c) => ({ item: c, score: 1 })),
  );
}
