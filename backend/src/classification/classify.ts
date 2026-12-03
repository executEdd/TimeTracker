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

/**
 * Proceso por ejecutable, luego por palabra clave y luego por URL.
 * - Gana la palabra clave más larga: "polizas xml" (Contabilidad electrónica) antes que "xml"
 *   (Facturación).
 * - Gana el dominio más específico: idse.imss.gob.mx antes que imss.gob.mx.
 * Con empate, el de menor número.
 */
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
  const byKeyword = longest(ordered, (p) =>
    p.keywords.filter((k) => hasPhrase(text, k)).map((k) => words(k).join(' ').length),
  );
  if (byKeyword) return byKeyword;

  const host = hostOf(window.url);
  if (!host) return null;
  return longest(ordered, (p) =>
    p.urlPatterns
      .map((pattern) => pattern.toLowerCase())
      .filter((h) => host === h || host.endsWith(`.${h}`))
      .map((h) => h.length),
  );
}

/** El proceso con la coincidencia más larga; con empate, el primero (el de menor número). */
function longest(ordered: ProcessHints[], lengths: (p: ProcessHints) => number[]) {
  let best: { process: ProcessHints; length: number } | null = null;
  for (const process of ordered) {
    const length = Math.max(0, ...lengths(process));
    if (length > 0 && (!best || length > best.length)) best = { process, length };
  }
  return best?.process ?? null;
}

function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}
