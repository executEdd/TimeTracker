// Regla 3: un alias del cliente aparece como palabras completas en el título, el archivo o la
// URL. "Prenomina_BS.xlsx" sí es BS; "OBSERVACIONES" no.
import { hasPhrase, words } from '../text';
import type { ClientHints, WindowInput } from '../types';

export function byAlias(window: WindowInput, clients: ClientHints[]): ClientHints | null {
  const text = words(
    [window.window_title, window.tab_title, window.file_path, window.url].filter(Boolean).join(' '),
  );
  if (text.length === 0) return null;

  const matches = clients.flatMap((c) =>
    c.aliases
      .filter((alias) => hasPhrase(text, alias))
      .map((alias) => ({ client: c, alias: words(alias).join(' ') })),
  );
  // Un alias que es parte de otro más largo de otro cliente no cuenta: en "Nomina Luis Fernandez"
  // gana "LUIS FERNANDEZ" sobre "LUIS". Si quedan dos clientes (el título menciona a los dos), no
  // se adivina.
  const winners = new Set(
    matches
      .filter(
        (m) =>
          !matches.some(
            (other) =>
              other.client !== m.client &&
              other.alias.length > m.alias.length &&
              hasPhrase(words(other.alias), m.alias),
          ),
      )
      .map((m) => m.client),
  );
  return winners.size === 1 ? [...winners][0] : null;
}
