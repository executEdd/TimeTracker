// Regla 1: la ruta del archivo está dentro de una carpeta del cliente (sin importar mayúsculas
// ni el tipo de diagonal).
import { normalizePath } from '../text';
import type { ClientHints, WindowInput } from '../types';

export function byFolderPath(window: WindowInput, clients: ClientHints[]): ClientHints | null {
  if (!window.file_path) return null;
  const file = normalizePath(window.file_path);
  return (
    clients.find((c) =>
      c.folderPaths.some((folder) => {
        const root = normalizePath(folder);
        return root !== '' && (file === root || file.startsWith(`${root}/`));
      }),
    ) ?? null
  );
}
