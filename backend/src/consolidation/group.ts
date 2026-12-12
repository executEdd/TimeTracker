// Agrupa los eventos de un usuario en un día: un grupo por [cliente + proceso] (spec §4).
// Sin cliente, el grupo es "Sin clasificar" de ese proceso. El tiempo inactivo:
// - discard: no cuenta;
// - keep: suma al grupo de la actividad anterior, aunque esa actividad esté en un bloque que ya no
//   se rehace (confirmado, ajustado…): entonces abre un grupo nuevo de ese cliente y proceso;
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

type Target = { key: string; clientId: string | null; processId: string | null };

/**
 * `kept`: eventos del día que ya están en bloques que se conservan. No se agrupan de nuevo, pero
 * cuentan como la actividad anterior de un tiempo inactivo que se mantiene.
 */
export function groupEvents(events: GroupableEvent[], kept: GroupableEvent[] = []): Group[] {
  const keptIds = new Set(kept.map((e) => e.id));
  const sorted = [...events, ...kept].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  const groups = new Map<string, Group & { toolSet: Set<string> }>();
  let previous: Target | null = null;

  for (const e of sorted) {
    if (e.kind === 'idle' && e.idleResolution !== 'keep' && e.idleResolution !== 'reassign') {
      continue;
    }
    // "Mantener" sin actividad anterior en el día no tiene a dónde sumar.
    const target: Target | null =
      e.kind === 'idle' && e.idleResolution === 'keep'
        ? previous
        : {
            key: `${e.clientId ?? '-'}|${e.processId ?? '-'}`,
            clientId: e.clientId,
            processId: e.processId,
          };
    if (target === null) continue;
    previous = target;
    if (keptIds.has(e.id)) continue;

    let group = groups.get(target.key);
    if (!group) {
      group = {
        clientId: target.clientId,
        processId: target.processId,
        seconds: 0,
        tools: [],
        eventIds: [],
        toolSet: new Set(),
      };
      groups.set(target.key, group);
    }
    group.seconds += seconds(e);
    group.eventIds.push(e.id);
    const t = tool(e);
    if (t) group.toolSet.add(t);
  }

  return [...groups.values()].map(({ toolSet, ...g }) => ({ ...g, tools: [...toolSet].sort() }));
}
