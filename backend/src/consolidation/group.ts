// Agrupa los eventos de un usuario en un día: un grupo por [cliente + proceso] (spec §4).
// Sin cliente, el grupo es "Sin clasificar" de ese proceso. El tiempo inactivo:
// - discard: no cuenta;
// - keep: suma al grupo de la actividad anterior;
// - reassign: va al cliente y proceso que eligió el usuario (ya vienen en el evento).

export type GroupableEvent = {
  id: string;
  kind: 'window' | 'idle' | 'external' | 'manual';
  startedAt: Date;
  endedAt: Date;
  clientId: string | null;
  processId: string | null;
  idleResolution: 'discard' | 'keep' | 'reassign' | null;
  processName: string | null;
  externalType: string | null;
};

export type Group = {
  clientId: string | null;
  processId: string | null;
  seconds: number;
  tools: string[];
  eventIds: string[];
};

const seconds = (e: GroupableEvent) =>
  Math.max(0, Math.round((e.endedAt.getTime() - e.startedAt.getTime()) / 1000));

/** Herramienta que se muestra en el bloque: el ejecutable, o el tipo de actividad externa. */
function tool(e: GroupableEvent): string | null {
  if (e.kind === 'window') return e.processName;
  if (e.kind === 'external') return e.externalType;
  if (e.kind === 'manual') return 'manual';
  return null;
}

export function groupEvents(events: GroupableEvent[]): Group[] {
  const sorted = [...events].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  const groups = new Map<string, Group & { toolSet: Set<string> }>();
  let previousKey: string | null = null;

  for (const e of sorted) {
    if (e.kind === 'idle' && e.idleResolution !== 'keep' && e.idleResolution !== 'reassign') {
      continue;
    }
    // "Mantener" sin actividad anterior en el día no tiene a dónde sumar.
    const key: string | null =
      e.kind === 'idle' && e.idleResolution === 'keep'
        ? previousKey
        : `${e.clientId ?? '-'}|${e.processId ?? '-'}`;
    if (key === null) continue;

    let group = groups.get(key);
    if (!group) {
      group = {
        clientId: e.clientId,
        processId: e.processId,
        seconds: 0,
        tools: [],
        eventIds: [],
        toolSet: new Set(),
      };
      groups.set(key, group);
    }
    group.seconds += seconds(e);
    group.eventIds.push(e.id);
    const t = tool(e);
    if (t) group.toolSet.add(t);
    previousKey = key;
  }

  return [...groups.values()].map(({ toolSet, ...g }) => ({ ...g, tools: [...toolSet].sort() }));
}
