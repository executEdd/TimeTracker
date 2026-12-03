// Cliente y proceso de una ventana, con las reglas en el orden de la spec §3. La primera que
// acierta gana. La regla temporal (4) no está aquí: necesita los eventos vecinos.
import { byAlias } from './rules/alias.rule';
import { byFolderPath } from './rules/folder-path.rule';
import { bySoftwareHeader } from './rules/software-header.rule';
import { hasPhrase, words } from './text';
import type { ClientHints, ClientRule, ProcessHints, WindowInput } from './types';

const CLIENT_RULES: [ClientRule, typeof byFolderPath][] = [
  ['FOLDER', byFolderPath],
  ['HEADER', bySoftwareHeader],
  ['ALIAS', byAlias],
];

export function classifyClient(
  window: WindowInput,
  clients: ClientHints[],
): { client: ClientHints; by: ClientRule } | null {
  for (const [by, rule] of CLIENT_RULES) {
    const client = rule(window, clients);
    if (client) return { client, by };
  }
  return null;
}

/** Proceso por ejecutable, luego por palabras clave y luego por URL. Empata el de menor número. */
export function classifyProcess(
  window: WindowInput,
  processes: ProcessHints[],
): ProcessHints | null {
  const ordered = [...processes].sort((a, b) => a.code - b.code);
  const exe = window.process_name.toLowerCase();
  const byExe = ordered.find((p) => p.executables.some((e) => e.toLowerCase() === exe));
  if (byExe) return byExe;

  const text = words(
    [window.window_title, window.tab_title, window.file_path].filter(Boolean).join(' '),
  );
  const byKeyword = ordered.find((p) => p.keywords.some((k) => hasPhrase(text, k)));
  if (byKeyword) return byKeyword;

  const host = hostOf(window.url);
  if (!host) return null;
  return (
    ordered.find((p) =>
      p.urlPatterns.some((pattern) => {
        const h = pattern.toLowerCase();
        return host === h || host.endsWith(`.${h}`);
      }),
    ) ?? null
  );
}

function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}
