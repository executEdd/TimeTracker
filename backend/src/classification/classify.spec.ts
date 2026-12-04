// Casos de CLAUDE.md ("Casos que deben pasar", spec §3) con el catálogo del seed.
import { classifyClient, classifyProcess } from './classify';
import { byTemporal, isCommunication } from './rules/temporal.rule';
import type { ClientHints, ProcessHints, WindowInput } from './types';

const bs: ClientHints = {
  id: 'bs',
  name: 'BS Ecológico',
  rfc: 'BEC010101AAA',
  aliases: ['BS'],
  folderPaths: ['Z:\\Clientes\\BS_ECOLOGICO'],
  aspelCompanies: ['Empresa 04'],
};
const luis: ClientHints = {
  id: 'luis',
  name: 'Luis Fernández',
  rfc: null,
  aliases: ['LUIS FERNANDEZ'],
  folderPaths: ['Z:\\Clientes\\LUIS_FERNANDEZ'],
  aspelCompanies: [],
};
const clients = [bs, luis];

const process = (code: number, name: string, extra: Partial<ProcessHints>): ProcessHints => ({
  id: `p${code}`,
  code,
  name,
  color: '#000',
  executables: [],
  keywords: [],
  urlPatterns: [],
  ...extra,
});
const processes = [
  process(2, 'IMPUESTOS FEDERALES Y ESTATALES', { urlPatterns: ['sat.gob.mx'], keywords: ['isr'] }),
  process(3, 'NOMINA', { executables: ['NOI.exe'], keywords: ['noi', 'nomina', 'prenomina'] }),
  process(4, 'FACTURACION Y COMPLEMENTO', { keywords: ['factura'] }),
];

const excel = (title: string, file_path?: string): WindowInput => ({
  process_name: 'EXCEL.EXE',
  window_title: title,
  file_path,
});

describe('clasificación de cliente', () => {
  it('regla de ruta: Z:\\Clientes\\BS_ECOLOGICO\\... es BS Ecológico', () => {
    const result = classifyClient(
      excel('Balance.xlsx - Excel', 'z:/clientes/bs_ecologico/2026/Balance.xlsx'),
      clients,
    );
    expect(result).toMatchObject({ client: { id: 'bs' }, by: 'FOLDER' });
  });

  it('la ruta no confunde una carpeta que solo empieza igual', () => {
    expect(
      classifyClient(excel('x', 'Z:\\Clientes\\BS_ECOLOGICO_VIEJO\\a.xlsx'), [
        { ...bs, aliases: [] },
      ]),
    ).toBeNull();
  });

  it('regla de encabezado: Aspel NOI con Empresa 04 es BS Ecológico · Nómina', () => {
    const window: WindowInput = {
      process_name: 'NOI.exe',
      window_title: 'Aspel NOI 11.0 - Empresa 04 - BS ECOLOGICO SA DE CV',
    };
    expect(classifyClient(window, clients)).toMatchObject({ client: { id: 'bs' }, by: 'HEADER' });
    expect(classifyProcess(window, processes)?.code).toBe(3);
    expect(classifyProcess({ ...window, process_name: 'otro.exe' }, processes)?.code).toBe(3);
  });

  it('regla de alias: Prenomina_BS.xlsx es BS Ecológico · Nómina', () => {
    const window = excel('Prenomina_BS.xlsx - Excel');
    expect(classifyClient(window, clients)).toMatchObject({ client: { id: 'bs' }, by: 'ALIAS' });
    expect(classifyProcess(window, processes)?.code).toBe(3);
  });

  it('"OBSERVACIONES" no hace match con el alias BS', () => {
    expect(classifyClient(excel('OBSERVACIONES.xlsx - Excel'), clients)).toBeNull();
  });

  it('un alias de varias palabras, sin acentos ni mayúsculas', () => {
    expect(classifyClient(excel('Declaración Luis_Fernández.pdf'), clients)?.client.id).toBe(
      'luis',
    );
  });
});

describe('clasificación de proceso', () => {
  it('por URL: el portal del SAT es Impuestos', () => {
    const window: WindowInput = {
      process_name: 'msedge.exe',
      window_title: 'Portal SAT - Microsoft Edge',
      url: 'https://www.sat.gob.mx/portal/public/tramites',
    };
    expect(classifyProcess(window, processes)?.code).toBe(2);
  });

  it('sin pistas no hay proceso', () => {
    expect(classifyProcess(excel('Libro1 - Excel'), processes)).toBeNull();
  });
});

describe('regla temporal (WhatsApp y correo)', () => {
  const at = (from: string, to: string) => ({
    startedAt: new Date(`2026-12-02T${from}:00Z`),
    endedAt: new Date(`2026-12-02T${to}:00Z`),
  });

  it('WhatsApp y Gmail son mensajería; Excel no', () => {
    expect(isCommunication({ process_name: 'WhatsApp.exe' })).toBe(true);
    expect(isCommunication({ process_name: 'chrome.exe', url: 'https://mail.google.com/x' })).toBe(
      true,
    );
    expect(isCommunication(excel('Libro1'))).toBe(false);
  });

  it('hereda el cliente del vecino clasificado más cercano dentro de 5 min', () => {
    const neighbors = [
      { ...at('14:00', '14:50'), clientId: 'luis' },
      { ...at('15:03', '15:30'), clientId: 'bs' },
    ];
    expect(byTemporal(at('15:00', '15:02'), neighbors)).toBe('bs');
  });

  it('más de 5 min de distancia no hereda nada', () => {
    expect(byTemporal(at('15:00', '15:02'), [{ ...at('15:10', '15:30'), clientId: 'bs' }])).toBe(
      null,
    );
  });
});
