// Regla 1: la ruta del archivo está dentro de una carpeta del cliente (sin importar mayúsculas
// ni el tipo de diagonal). Con carpetas anidadas gana la más profunda; si dos clientes tienen la
// misma carpeta, no se adivina.
import { normalizePath, uniqueBest } from '../text';
import type { ClientHints, WindowInput } from '../types';

export function byFolderPath(window: WindowInput, clients: ClientHints[]): ClientHints | null {
  if (!window.file_path) return null;
  const file = normalizePath(window.file_path);
  return uniqueBest(
    clients.flatMap((c) =>
      c.folderPaths
        .map(normalizePath)
        .filter((root) => root !== '' && (file === root || file.startsWith(`${root}/`)))
        .map((root) => ({ item: c, score: root.length })),
    ),
  );
}
