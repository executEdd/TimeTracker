// Casos A y B de CLAUDE.md (spec §4) y el tiempo inactivo.
import { type GroupableEvent, groupEvents } from './group';

let n = 0;
const at = (hhmm: string) => new Date(`2026-12-02T${hhmm}:00Z`);
function event(
  from: string,
  to: string,
  clientId: string | null,
  processId: string | null,
  extra: Partial<GroupableEvent> = {},
): GroupableEvent {
  n += 1;
  return {
    id: `e${n}`,
    kind: 'window',
    startedAt: at(from),
    endedAt: at(to),
    clientId,
    processId,
    idleResolution: null,
    processName: 'EXCEL.EXE',
    externalType: null,
    ...extra,
  };
}

const minutes = (s: number) => s / 60;

describe('consolidación en bloques', () => {
  it('caso A: 30 + 35 min de Nóminas de A y 20 min de Facturación de B → 2 bloques (1:05 y 0:20)', () => {
    const groups = groupEvents([
      event('15:00', '15:30', 'A', 'nomina'),
      event('15:30', '15:50', 'B', 'facturacion'),
      event('15:50', '16:25', 'A', 'nomina', { processName: 'NOI.exe' }),
    ]);
    expect(groups).toHaveLength(2);
    const a = groups.find((g) => g.clientId === 'A');
    const b = groups.find((g) => g.clientId === 'B');
    expect(minutes(a?.seconds ?? 0)).toBe(65);
    expect(minutes(b?.seconds ?? 0)).toBe(20);
    expect(a?.tools).toEqual(['EXCEL.EXE', 'NOI.exe']);
  });

  it('caso B: 45 min de Nóminas de A y 50 min de Impuestos de A → 2 bloques del mismo cliente', () => {
    const groups = groupEvents([
      event('15:00', '15:45', 'A', 'nomina'),
      event('15:45', '16:35', 'A', 'impuestos'),
    ]);
    expect(groups.map((g) => [g.clientId, g.processId, minutes(g.seconds)])).toEqual([
      ['A', 'nomina', 45],
      ['A', 'impuestos', 50],
    ]);
  });

  it('sin cliente: un bloque "Sin clasificar" por proceso', () => {
    const groups = groupEvents([
      event('15:00', '15:10', null, null),
      event('15:10', '15:15', null, null),
      event('15:15', '15:20', null, 'nomina'),
    ]);
    expect(groups.map((g) => [g.clientId, g.processId, minutes(g.seconds)])).toEqual([
      [null, null, 15],
      [null, 'nomina', 5],
    ]);
  });

  it('inactivo: descartar no cuenta, mantener suma a lo anterior, reasignar va a lo elegido', () => {
    const groups = groupEvents([
      event('15:00', '15:30', 'A', 'nomina'),
      event('15:30', '15:40', null, null, { kind: 'idle', idleResolution: 'keep' }),
      event('15:40', '16:00', null, null, { kind: 'idle', idleResolution: 'discard' }),
      event('16:00', '16:25', 'B', 'reunion', { kind: 'idle', idleResolution: 'reassign' }),
    ]);
    expect(groups.map((g) => [g.clientId, g.processId, minutes(g.seconds)])).toEqual([
      ['A', 'nomina', 40],
      ['B', 'reunion', 25],
    ]);
  });

  it('mantener suma al cliente anterior aunque su bloque ya no se rehaga', () => {
    // 15:00–15:30 de A quedó en un bloque confirmado; antes hubo 20 min de B sin tocar.
    const confirmed = event('15:00', '15:30', 'A', 'nomina');
    const groups = groupEvents(
      [
        event('14:40', '15:00', 'B', 'facturacion'),
        event('15:30', '15:40', null, null, { kind: 'idle', idleResolution: 'keep' }),
      ],
      [confirmed],
    );
    expect(groups.map((g) => [g.clientId, g.processId, minutes(g.seconds)])).toEqual([
      ['B', 'facturacion', 20],
      ['A', 'nomina', 10],
    ]);
    expect(groups.flatMap((g) => g.eventIds)).not.toContain(confirmed.id);
  });

  it('los eventos de bloques conservados no se vuelven a sumar', () => {
    const groups = groupEvents(
      [event('16:00', '16:10', 'A', 'nomina')],
      [event('15:00', '15:30', 'A', 'nomina')],
    );
    expect(groups.map((g) => minutes(g.seconds))).toEqual([10]);
  });

  it('una reunión (externa) lleva su tipo en las herramientas', () => {
    const [group] = groupEvents([
      event('16:00', '16:02', 'A', 'reunion', { kind: 'external', externalType: 'meeting' }),
    ]);
    expect(group).toMatchObject({ seconds: 120, tools: ['meeting'] });
  });
});
