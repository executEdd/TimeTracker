// Clientes y procesos para los selectores del panel (botones rápidos y actividad manual).
import { isTauri } from '@tauri-apps/api/core';
import { useEffect, useState } from 'react';
import { type Catalog, commands } from '../bindings';

// En el navegador (sin Tauri) se simula el catálogo para revisar el diseño.
const previewCatalog: Catalog = {
  clients: [
    { id: 'c1', name: 'BS Ecológico' },
    { id: 'c2', name: 'Luis Fernández' },
    { id: 'c3', name: 'Planeta' },
  ],
  processes: [
    { id: 'p14', name: 'ATENCION A CLIENTE - REUNION' },
    { id: 'p13', name: 'MEDIOS DE DEFENSA' },
    { id: 'p3', name: 'NOMINA' },
  ],
};

export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function useCatalog() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const load = isTauri() ? commands.catalog() : wait(400).then(() => previewCatalog);
    load
      .then(setCatalog)
      .catch((err) =>
        setError(typeof err === 'string' ? err : 'No se pudo cargar la lista de clientes'),
      );
  }, []);
  return { catalog, error };
}

/** El primer proceso cuyo nombre cumpla `pattern`, para dejarlo elegido de entrada. */
export function processMatching(catalog: Catalog, pattern: RegExp) {
  return catalog.processes.find((p) => pattern.test(p.name))?.id ?? '';
}
