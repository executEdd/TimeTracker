import type { ReportBlock } from '../reports/compute';
import {
  activityLines,
  askContext,
  type CatalogClient,
  type CatalogProcess,
  catalogText,
  type EventInput,
  explanationData,
  hostOf,
  inHours,
  noteOf,
  parseSuggestion,
} from './prompts';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 2, 15, minute));

function windowEvent(minutes: [number, number], processName: string, title: string, url?: string) {
  return {
    kind: 'window',
    startedAt: at(minutes[0]),
    endedAt: at(minutes[1]),
    processName,
    windowTitle: title,
    tabTitle: null,
    url: url ?? null,
    externalType: null,
    note: null,
  } satisfies EventInput;
}

const clients: CatalogClient[] = [
  { id: 'c-bs', name: 'BS Ecológico', aliases: ['BS'], aspelCompanies: ['Empresa 04'] },
  { id: 'c-planeta', name: 'Planeta', aliases: [], aspelCompanies: [] },
];
const processes: CatalogProcess[] = [
  { id: 'p-imp', code: 2, name: 'Impuestos federales y estatales', keywords: ['declaración'] },
  { id: 'p-nom', code: 3, name: 'Nómina', keywords: ['nómina', 'prenómina'] },
];

describe('activityLines', () => {
  it('junta la misma actividad y ordena de la que más tiempo tomó a la que menos', () => {
    const lines = activityLines([
      windowEvent([0, 5], 'EXCEL.EXE', 'Prenomina_BS.xlsx - Excel'),
      windowEvent([5, 25], 'NOI.exe', 'Aspel NOI 11.0 - Empresa 04'),
      windowEvent([25, 30], 'EXCEL.EXE', 'Prenomina_BS.xlsx - Excel'),
    ]);
    expect(lines).toEqual([
      '- 20 min · NOI.exe · "Aspel NOI 11.0 - Empresa 04"',
      '- 10 min · EXCEL.EXE · "Prenomina_BS.xlsx - Excel"',
    ]);
  });

  it('manda el dominio y no la ruta ni los parámetros, y tapa el RFC del título', () => {
    const [line] = activityLines([
      windowEvent(
        [0, 3],
        'chrome.exe',
        'Constancia BEC190101AB1 - Google Chrome',
        'https://www.sat.gob.mx/aplicacion/constancia?rfc=BEC190101AB1',
      ),
    ]);
    expect(line).toBe('- 3 min · chrome.exe · "Constancia [RFC] - Google Chrome" · www.sat.gob.mx');
  });

  it('describe las actividades fuera de la computadora y su nota', () => {
    const [line] = activityLines([
      {
        ...windowEvent([0, 30], '', ''),
        kind: 'external',
        processName: null,
        windowTitle: null,
        externalType: 'call',
        note: 'Dudas de la nómina',
      },
    ]);
    expect(line).toBe('- 30 min · fuera de la computadora: llamada · nota: "Dudas de la nómina"');
  });

  it('un archivo abierto en el navegador no manda su ruta', () => {
    expect(hostOf('file:///Z:/Clientes/BS_ECOLOGICO/Recibos.pdf')).toBeNull();
    expect(hostOf('no es url')).toBeNull();
  });
});

describe('catálogo y sugerencia', () => {
  it('usa claves cortas para clientes y actividades', () => {
    const text = catalogText(clients, processes);
    expect(text).toContain('C1: BS Ecológico (alias: BS; empresas en Aspel: Empresa 04)');
    expect(text).toContain('C2: Planeta');
    expect(text).toContain('A3: Nómina (palabras: nómina, prenómina)');
  });

  it('pasa las claves a ids del catálogo', () => {
    expect(
      parseSuggestion(
        { cliente: 'c1', actividad: 'A3', confianza: 'alta', motivo: ' Por Prenomina_BS. ' },
        clients,
        processes,
      ),
    ).toEqual({
      client_id: 'c-bs',
      client_name: 'BS Ecológico',
      process_id: 'p-nom',
      process_name: 'Nómina',
      confidence: 'alta',
      reason: 'Por Prenomina_BS.',
    });
  });

  it('una clave que no existe queda en null y la confianza baja', () => {
    expect(
      parseSuggestion(
        { cliente: 'C9', actividad: 'A99', confianza: 'alta', motivo: 'x' },
        clients,
        processes,
      ),
    ).toMatchObject({ client_id: null, process_id: null, confidence: 'baja' });
  });

  it('la nota no lleva comillas y cabe en el bloque', () => {
    expect(noteOf({ nota: '"Revisión de la prenómina."' })).toBe('Revisión de la prenómina.');
    expect(noteOf({ nota: 'x'.repeat(600) })).toHaveLength(500);
  });
});

describe('explanationData', () => {
  const block = (
    clientId: string,
    clientName: string,
    userId: string,
    hours: number,
    rework: 'CLIENT' | 'FIRM' | null = null,
  ): ReportBlock => ({
    userId,
    userName: userId === 'u1' ? 'Contador 1' : 'Contador 2',
    date: '2026-12-02',
    clientId,
    clientName,
    processId: 'p-nom',
    processName: 'Nómina',
    processColor: '#000',
    seconds: hours * 3600,
    reworkCause: rework,
  });
  const blocks = [
    block('c-bs', 'BS Ecológico', 'u1', 2),
    block('c-ren', 'Renacido', 'u1', 3, 'CLIENT'),
    block('c-ren', 'Renacido', 'u2', 1, 'FIRM'),
  ];
  const rates = [
    { clientId: 'c-bs', hourlyRate: 900, validFrom: '2026-01-01', validTo: null },
    { clientId: 'c-ren', hourlyRate: 200, validFrom: '2026-01-01', validTo: null },
  ];
  const costs = new Map([
    ['u1', 300],
    ['u2', 500],
  ]);

  it('sin cliente manda solo la tabla del periodo', () => {
    const data = explanationData(blocks, rates, costs, '2026-12-01', '2026-12-04');
    expect(data).toEqual({
      periodo: { desde: '2026-12-01', hasta: '2026-12-04' },
      clientes: [
        expect.objectContaining({ cliente: 'Renacido', horas: 4, margen: -600 }),
        expect.objectContaining({ cliente: 'BS Ecológico', horas: 2, margen: 1200 }),
      ],
    });
  });

  it('con cliente agrega su tarifa, horas por actividad y contador y reprocesos', () => {
    const data = explanationData(blocks, rates, costs, '2026-12-01', '2026-12-04', 'c-ren');
    expect(data?.cliente).toEqual({
      nombre: 'Renacido',
      tarifa_por_hora: 200,
      horas_por_actividad: [{ actividad: 'Nómina', horas: 4 }],
      por_contador: [
        { contador: 'Contador 1', horas: 3, costo: 900 },
        { contador: 'Contador 2', horas: 1, costo: 500 },
      ],
      reprocesos: { por_el_cliente: 1, por_el_despacho: 1 },
    });
  });

  it('un cliente sin bloques en el periodo no tiene explicación', () => {
    expect(explanationData(blocks, rates, costs, '2026-12-01', '2026-12-04', 'c-x')).toBeNull();
  });
});

describe('preguntas', () => {
  it('el contexto dice la fecha, quién pregunta y qué datos ve su rol', () => {
    const operator = askContext('2026-12-04', 'OPERATOR', 'Contador 1');
    expect(operator).toContain('Quien pregunta es Contador 1, contador');
    expect(operator).toContain('solo le dan sus propios datos');
    expect(operator).toContain('solo puede ver su propio trabajo');
    const admin = askContext('2026-12-04', 'ADMIN', 'Administrador');
    expect(admin).toContain('todo el despacho');
    expect(admin).toContain('Hoy es 2026-12-04');
  });

  it('supervisión ve los datos de todo el despacho, pero no la rentabilidad', () => {
    const supervisor = askContext('2026-12-04', 'SUPERVISOR', 'Supervisora');
    expect(supervisor).toContain('Quien pregunta es Supervisora, de supervisión');
    expect(supervisor).toContain('todo el despacho');
    expect(supervisor).toContain('no tiene rentabilidad');
    expect(supervisor).toContain('solo lo ve la administración');
    expect(askContext('2026-12-04', 'ADMIN', 'Administrador')).not.toContain(
      'no tiene rentabilidad',
    );
  });

  it('las herramientas devuelven horas en lugar de segundos', () => {
    expect(inHours([{ name: 'BS', seconds: 5400, by_user: [{ seconds: 1800 }] }])).toEqual([
      { name: 'BS', horas: 1.5, by_user: [{ horas: 0.5 }] },
    ]);
  });
});
