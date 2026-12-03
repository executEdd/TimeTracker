// Regla 3: un alias del cliente aparece como palabra completa en el título, el archivo o la URL.
// "Prenomina_BS.xlsx" sí es BS; "OBSERVACIONES" no.
import { hasPhrase, words } from '../text';
import type { ClientHints, WindowInput } from '../types';

export function byAlias(window: WindowInput, clients: ClientHints[]): ClientHints | null {
  const text = words(
    [window.window_title, window.tab_title, window.file_path, window.url].filter(Boolean).join(' '),
  );
  if (text.length === 0) return null;
  return clients.find((c) => c.aliases.some((alias) => hasPhrase(text, alias))) ?? null;
}
