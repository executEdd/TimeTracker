// Casos de la spec y títulos reales que capturó el agente en Windows 11, con las actividades del
// seed (mismos números, palabras clave y dominios). Complementan classify.spec.ts.
import { classifyClient, classifyProcess } from './classify';
import { byTemporal, isCommunication, nearestNeighbor } from './rules/temporal.rule';
import { words } from './text';
import type { ClientHints, ProcessHints, WindowInput } from './types';

const client = (id: string, name: string, extra: Partial<ClientHints> = {}): ClientHints => ({
  id,
  name,
  rfc: null,
  aliases: [],
  folderPaths: [],
  aspelCompanies: [],
  ...extra,
});
const bs = client('bs', 'BS Ecológico', {
  rfc: 'BEC010101AAA',
  aliases: ['BS'],
  folderPaths: ['Z:\\Clientes\\BS_ECOLOGICO'],
  aspelCompanies: ['Empresa 04'],
});
const planeta = client('planeta', 'Planeta', {
  aliases: ['PLANETA'],
  folderPaths: ['Z:\\Clientes\\PLANETA'],
});
const luis = client('luis', 'Luis Fernández', { aliases: ['LUIS FERNANDEZ'] });
const luisGarcia = client('luis-garcia', 'Luis García', { aliases: ['LUIS'] });
const clients = [bs, planeta, luis, luisGarcia];

const process = (code: number, extra: Partial<ProcessHints>): ProcessHints => ({
  id: `p${code}`,
  code,
  name: `Actividad ${code}`,
  color: '#000',
  executables: [],
  keywords: [],
  urlPatterns: [],
  ...extra,
});
// Del seed: las palabras clave y dominios reales de cada actividad.
const processes = [
  process(1, { keywords: ['constancia', 'situacion fiscal', 'opinion de cumplimiento'] }),
  process(2, { keywords: ['declaracion', 'isr', 'iva'], urlPatterns: ['sat.gob.mx'] }),
  process(3, { executables: ['NOI.exe'], keywords: ['nomina', 'prenomina', 'timbrado'] }),
  process(4, { executables: ['SAE.exe'], keywords: ['factura', 'cfdi', 'xml'] }),
  process(6, { keywords: ['sua', 'idse'], urlPatterns: ['idse.imss.gob.mx'] }),
  process(7, { keywords: ['alta imss'], urlPatterns: ['imss.gob.mx'] }),
  process(8, { keywords: ['contabilidad electronica', 'polizas xml', 'balanza'] }),
  process(12, { keywords: ['papel de trabajo', 'papeles de trabajo'] }),
];

const excel = (title: string, file_path?: string): WindowInput => ({
  process_name: 'EXCEL.EXE',
  window_title: title,
  file_path,
});
const clientOf = (window: WindowInput) => classifyClient(window, clients)?.client.id ?? null;
const processOf = (window: WindowInput) => classifyProcess(window, processes)?.id ?? null;

describe('texto', () => {
  it('ignora acentos, separadores y palabras de unión', () => {
    expect(words('Prenómina_de_Verónica-Téllez.xlsx')).toEqual([
      'PRENOMINA',
      'VERONICA',
      'TELLEZ',
      'XLSX',
    ]);
  });
});

describe('proceso', () => {
  it('el ejemplo de la spec: "Papel_Trabajo_Impuestos…" es Papeles de trabajo', () => {
    const window = excel('Papel_Trabajo_Impuestos_BS_Ecologico_Nov2026.xlsx - Excel');
    expect(processOf(window)).toBe('p12');
    expect(clientOf(window)).toBe('bs');
  });

  it('gana la palabra clave más larga: "polizas xml" antes que "xml"', () => {
    expect(processOf(excel('Polizas XML diciembre.xlsx - Excel'))).toBe('p8');
    expect(processOf(excel('Factura 123.xml'))).toBe('p4');
  });

  it('en el portal del SAT, la palabra clave le gana al dominio', () => {
    const window: WindowInput = {
      process_name: 'chrome.exe',
      window_title: 'Opinión de cumplimiento - Google Chrome',
      url: 'https://www.sat.gob.mx/aplicacion/opinion',
    };
    expect(processOf(window)).toBe('p1');
  });

  it('gana el dominio más específico, aunque el general tenga menor número', () => {
    const inverted = [
      process(6, { urlPatterns: ['imss.gob.mx'] }),
      process(7, { urlPatterns: ['idse.imss.gob.mx'] }),
    ];
    const window: WindowInput = {
      process_name: 'chrome.exe',
      window_title: 'Inicio',
      url: 'https://idse.imss.gob.mx/imss/',
    };
    expect(classifyProcess(window, inverted)?.id).toBe('p7');
  });
});

describe('cliente', () => {
  it('si el título menciona a dos clientes, no adivina', () => {
    expect(clientOf(excel('Conciliacion BS y Planeta.xlsx - Excel'))).toBeNull();
  });

  it('el alias más largo gana si contiene al otro: "LUIS FERNANDEZ" sobre "LUIS"', () => {
    expect(clientOf(excel('Nomina Luis Fernandez.xlsx - Excel'))).toBe('luis');
    expect(clientOf(excel('Recibos Luis.xlsx - Excel'))).toBe('luis-garcia');
  });

  it('con carpetas anidadas gana la más profunda', () => {
    const general = client('general', 'Despacho', { folderPaths: ['Z:\\Clientes'] });
    const window = excel('Libro.xlsx - Excel', 'Z:\\Clientes\\PLANETA\\2026\\Libro.xlsx');
    expect(classifyClient(window, [general, planeta])?.client.id).toBe('planeta');
  });

  it('si dos clientes tienen la misma empresa de Aspel, no adivina', () => {
    const otro = client('otro', 'Otro', { aspelCompanies: ['Empresa 04'] });
    const noi: WindowInput = { process_name: 'NOI.exe', window_title: 'Aspel NOI - Empresa 04' };
    expect(classifyClient(noi, [bs, otro])).toBeNull();
  });
});

describe('regla temporal', () => {
  const at = (from: string, to: string) => ({
    startedAt: new Date(`2026-12-02T${from}:00Z`),
    endedAt: new Date(`2026-12-02T${to}:00Z`),
  });

  it('WhatsApp de escritorio se llama WhatsApp.Root.exe', () => {
    expect(isCommunication({ process_name: 'WhatsApp.Root.exe', window_title: 'Chat' })).toBe(true);
  });

  it('un mensaje de más de 5 min no hereda (spec: "bloque breve")', () => {
    const nomina = { ...at('15:00', '15:30'), clientId: 'bs' };
    expect(byTemporal(at('15:30', '15:50'), [nomina])).toBeNull();
    expect(byTemporal(at('15:30', '15:33'), [nomina])).toBe('bs');
  });

  it('devuelve el vecino completo, para heredar también su proceso', () => {
    const nomina = { ...at('15:00', '15:30'), clientId: 'bs', processId: 'p3' };
    expect(nearestNeighbor(at('15:31', '15:33'), [nomina])).toMatchObject({ processId: 'p3' });
  });

  it('a la misma distancia, hereda de lo anterior', () => {
    const antes = { ...at('15:00', '15:30'), clientId: 'bs' };
    const despues = { ...at('15:34', '15:50'), clientId: 'planeta' };
    expect(byTemporal(at('15:32', '15:32'), [despues, antes])).toBe('bs');
  });
});
