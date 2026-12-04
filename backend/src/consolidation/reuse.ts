// Al rehacer los bloques automáticos de un día, cada grupo nuevo se queda con el id del bloque sin
// tocar del mismo [cliente + proceso]. Así el id no cambia con cada lote del agente: la bandeja
// conserva la selección y lo que estaba abierto, y un cambio del contador no apunta a un bloque
// recién borrado. Sin Nest ni Prisma en tiempo de ejecución, para probarlo como función pura.

type Keyed = { clientId: string | null; processId: string | null };

const keyOf = (k: Keyed) => `${k.clientId ?? '-'}|${k.processId ?? '-'}`;

/**
 * Empareja los grupos con los bloques existentes de la misma clave. `blockId` es null cuando el
 * grupo necesita un bloque nuevo; `stale` son los bloques que ya no tienen grupo y se borran.
 */
export function matchBlocks<G extends Keyed>(
  existing: (Keyed & { id: string })[],
  groups: G[],
): { matched: { group: G; blockId: string | null }[]; stale: string[] } {
  const free = new Map<string, string[]>();
  for (const block of existing) {
    const ids = free.get(keyOf(block)) ?? [];
    ids.push(block.id);
    free.set(keyOf(block), ids);
  }
  const matched = groups.map((group) => ({
    group,
    blockId: free.get(keyOf(group))?.shift() ?? null,
  }));
  return { matched, stale: [...free.values()].flat() };
}
