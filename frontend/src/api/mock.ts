// Simulación de la API para trabajar sin backend (VITE_MOCK=1). Los nombres salen del seed de
// CLAUDE.md. Los tipos son provisionales (docs/plan-hackathon.md, T0.2 y T0.3): cuando /blocks y
// /catalog estén en shared/api.openapi.yaml, se cambian por los de schema.d.ts.
import type { Middleware } from 'openapi-fetch';
import type { Session, SessionUser } from '../auth/session';
import { todayInMexico } from '../lib/time';
import type {
  ActivityEvent,
  BlockPatch,
  ConfirmInput,
  ManualBlockInput,
  PrivacyStatus,
  Settings,
  SplitInput,
} from './types';

export interface MockClient {
  id: string;
  name: string;
  rfc: string;
  type: 'MORAL' | 'FISICA';
  active: boolean;
  responsible_user_id: string | null;
  aliases: string[];
  folder_paths: string[];
  aspel_companies: string[];
}

export interface MockProcess {
  id: string;
  code: number;
  name: string;
  color: string;
  executables: string[];
  keywords: string[];
  url_patterns: string[];
  is_external: boolean;
  active: boolean;
}

export interface MockBlock {
  id: string;
  user_id: string;
  date: string;
  client_id: string | null;
  client_name: string | null;
  process_id: string;
  process_name: string;
  process_color: string;
  measured_seconds: number;
  adjusted_seconds: number | null;
  adjust_reason: string | null;
  origin: 'AUTO' | 'ADJUSTED' | 'MANUAL';
  status: 'PENDING' | 'CONFIRMED' | 'DISCARDED';
  tools: string[];
  notes: string | null;
  is_rework: boolean;
  rework_cause: 'CLIENT' | 'FIRM' | null;
}

const MOCK_PASSWORD = 'demo123';

export const mockUsers: SessionUser[] = [
  { id: 'u-admin', name: 'Administrador', email: 'admin@despacho.test', role: 'ADMIN' },
  { id: 'u-contador1', name: 'Contador 1', email: 'contador1@despacho.test', role: 'OPERATOR' },
  { id: 'u-contador2', name: 'Contador 2', email: 'contador2@despacho.test', role: 'OPERATOR' },
];

// Reglas de clasificación de la spec §3: carpetas, empresas de Aspel y alias por cliente;
// ejecutables, palabras clave y URLs por proceso.
const makeClient = (
  id: string,
  name: string,
  rfc: string,
  rules: Partial<MockClient> = {},
): MockClient => ({
  id,
  name,
  rfc,
  type: rfc.length === 12 ? 'MORAL' : 'FISICA',
  active: true,
  responsible_user_id: 'u-contador1',
  aliases: [],
  folder_paths: [`Z:\\Clientes\\${name.toUpperCase().replace(/ /g, '_')}`],
  aspel_companies: [],
  ...rules,
});

export const mockClients: MockClient[] = [
  makeClient('c-bs', 'BS Ecológico', 'BEC1001011A1', {
    aliases: ['BS'],
    folder_paths: ['Z:\\Clientes\\BS_ECOLOGICO'],
    aspel_companies: ['Empresa 04'],
  }),
  makeClient('c-planeta', 'Planeta', 'PLA1002022B2', { aspel_companies: ['Empresa 02'] }),
  makeClient('c-renacido', 'Renacido', 'REN1003033C3', {
    responsible_user_id: 'u-contador2',
    aspel_companies: ['Empresa 07'],
  }),
  makeClient('c-luis', 'Luis Fernández', 'FELU800101AB4', {
    aliases: ['Luis F'],
    folder_paths: ['Z:\\Clientes\\LUIS_FERNANDEZ'],
  }),
  makeClient('c-veronica', 'Verónica Téllez', 'TEVE850202CD5', {
    responsible_user_id: 'u-contador2',
    aliases: ['Vero'],
    folder_paths: ['Z:\\Clientes\\VERONICA_TELLEZ'],
  }),
];

// Número en el catálogo del despacho (1–14): las actividades se declaran en ese orden.
let processCode = 0;
const makeProcess = (
  id: string,
  name: string,
  color: string,
  rules: Partial<MockProcess> = {},
): MockProcess => ({
  id,
  code: ++processCode,
  name,
  color,
  executables: [],
  keywords: [],
  url_patterns: [],
  is_external: false,
  active: true,
  ...rules,
});

// Catálogo de actividades que nos dio el despacho, con sus nombres tal cual.
export const mockProcesses: MockProcess[] = [
  makeProcess('p-constancia', 'CONSTANCIA DE SITUACION FISCAL Y 32-D (IMSS-SAT-INFO)', '#ca8a04', {
    keywords: ['constancia', '32-D', 'opinión de cumplimiento'],
  }),
  makeProcess('p-impuestos', 'IMPUESTOS FEDERALES Y ESTATALES', '#dc2626', {
    keywords: ['declaración', 'ISR', 'IVA', 'ISN'],
    url_patterns: ['sat.gob.mx'],
  }),
  makeProcess('p-nominas', 'NOMINA', '#2563eb', {
    executables: ['NOI.exe'],
    keywords: ['nómina', 'prenómina', 'timbrado', 'finiquito', 'aguinaldo'],
  }),
  makeProcess('p-facturacion', 'FACTURACION Y COMPLEMENTO', '#16a34a', {
    executables: ['SAE.exe'],
    keywords: ['factura', 'CFDI', 'complemento de pago'],
  }),
  makeProcess('p-diot', 'INFORMATIVA FEDERAL DIOT', '#9333ea', { keywords: ['DIOT'] }),
  makeProcess('p-ss', 'S.S. SUA-SIPARE-IDSE-CONCILIACION', '#db2777', {
    executables: ['SUA.exe'],
    keywords: ['cuotas', 'SIPARE', 'conciliación'],
    url_patterns: ['idse', 'sipare'],
  }),
  makeProcess('p-imss', 'MOVIMIENTOS IMSS', '#4f46e5', {
    keywords: ['alta IMSS', 'baja IMSS', 'modificación salarial'],
    url_patterns: ['imss.gob.mx'],
  }),
  makeProcess('p-contabilidad-e', 'CONTABILIDAD ELECTRONICA', '#0d9488', {
    keywords: ['balanza', 'catálogo de cuentas'],
  }),
  makeProcess('p-informativas-ss', 'INFORMATIVAS S.S. ICSOE-SISUB-SIROC', '#65a30d', {
    keywords: ['ICSOE', 'SISUB', 'SIROC'],
  }),
  makeProcess('p-estados', 'ESTADOS FINANCIEROS', '#0284c7', {
    keywords: ['estado de resultados', 'balance general'],
  }),
  makeProcess('p-contabilidad', 'CONTABILIDAD', '#4b5563', {
    executables: ['COI.exe'],
    keywords: ['póliza'],
  }),
  makeProcess('p-papeles', 'PAPELES DE TRABAJO - DETERM. DE IMPUESTOS', '#c026d3', {
    keywords: ['papel de trabajo', 'determinación'],
  }),
  makeProcess('p-defensa', 'MEDIOS DE DEFENSA', '#ea580c', {
    keywords: ['requerimiento', 'recurso', 'juicio'],
  }),
  makeProcess('p-atencion', 'ATENCION A CLIENTE - REUNION', '#0891b2', { is_external: true }),
];

type BlockSeed = Pick<MockBlock, 'measured_seconds' | 'tools'> &
  Partial<MockBlock> & { client: string | null; process: string };

// Un día de contador1: 10 bloques, 2 "Sin clasificar".
const blockSeeds: BlockSeed[] = [
  {
    client: 'c-bs',
    process: 'p-nominas',
    measured_seconds: 3900,
    tools: ['EXCEL.EXE', 'NOI.exe', 'chrome.exe'],
  },
  { client: 'c-planeta', process: 'p-facturacion', measured_seconds: 1200, tools: ['chrome.exe'] },
  {
    client: 'c-bs',
    process: 'p-impuestos',
    measured_seconds: 3000,
    tools: ['COI.exe', 'EXCEL.EXE'],
  },
  { client: null, process: 'p-diot', measured_seconds: 900, tools: ['WhatsApp.exe'] },
  {
    client: 'c-renacido',
    process: 'p-nominas',
    measured_seconds: 2700,
    adjusted_seconds: 2400,
    adjust_reason: 'Dejé el archivo abierto a la hora de la comida',
    origin: 'ADJUSTED',
    tools: ['EXCEL.EXE', 'NOI.exe'],
  },
  { client: 'c-luis', process: 'p-atencion', measured_seconds: 3600, tools: ['Reunión'] },
  {
    client: 'c-veronica',
    process: 'p-impuestos',
    measured_seconds: 2400,
    status: 'CONFIRMED',
    tools: ['chrome.exe', 'EXCEL.EXE'],
  },
  { client: null, process: 'p-impuestos', measured_seconds: 1500, tools: ['EXCEL.EXE'] },
  {
    client: 'c-planeta',
    process: 'p-nominas',
    measured_seconds: 1800,
    is_rework: true,
    rework_cause: 'CLIENT',
    notes: 'Las incidencias llegaron tarde; se rehízo la nómina',
    tools: ['NOI.exe'],
  },
  {
    client: 'c-luis',
    process: 'p-atencion',
    measured_seconds: 600,
    origin: 'MANUAL',
    notes: 'Llamada desde el celular',
    tools: ['Teléfono'],
  },
];

// Un bloque pendiente con los nombres y el color que salen del catálogo.
function makeBlock(id: string, date: string, { client, process, ...fields }: BlockSeed): MockBlock {
  const proc = mockProcesses.find((p) => p.id === process) as MockProcess;
  return {
    id,
    user_id: 'u-contador1',
    date,
    client_id: client,
    client_name: mockClients.find((c) => c.id === client)?.name ?? null,
    process_id: proc.id,
    process_name: proc.name,
    process_color: proc.color,
    adjusted_seconds: null,
    adjust_reason: null,
    origin: 'AUTO',
    status: 'PENDING',
    notes: null,
    is_rework: false,
    rework_cause: null,
    ...fields,
  };
}

export function mockBlocks(date: string): MockBlock[] {
  return blockSeeds.map((seed, i) => makeBlock(`b-${date}-${i + 1}`, date, seed));
}

// Inicia sesión en la simulación con el correo completo o solo el usuario (`contador1`).
export function mockLogin(login: string, password = MOCK_PASSWORD): Session | null {
  const user = mockUsers.find((u) => u.email === login || u.email.split('@')[0] === login);
  return user && password === MOCK_PASSWORD ? { token: `mock-${user.id}`, user } : null;
}

// Bloques por día, en memoria: los cambios duran hasta recargar la página.
const store = new Map<string, MockBlock[]>();

function blocksOf(date: string): MockBlock[] {
  if (!store.has(date)) store.set(date, mockBlocks(date));
  return store.get(date) as MockBlock[];
}

// El id lleva el día: `b-2026-12-03-1`.
const findBlock = (id: string) => blocksOf(id.slice(2, 12)).find((b) => b.id === id);

// Lo que respondería el backend: los datos, o el error con su estado HTTP.
export type MockResult<T> = { data: T } | { status: number; message: string };

const fail = (status: number, message: string) => ({ status, message });

const nextId = (date: string) =>
  `b-${date}-${Math.max(0, ...blocksOf(date).map((b) => Number(b.id.split('-').at(-1)))) + 1}`;

// El bloque, si existe y sigue pendiente; si no, el error.
function pendingBlock(id: string): MockBlock | { status: number; message: string } {
  const block = findBlock(id);
  if (!block) return fail(404, 'No existe el bloque');
  if (block.status !== 'PENDING') return fail(409, 'El bloque ya no está pendiente');
  return block;
}

const effective = (b: MockBlock) => b.adjusted_seconds ?? b.measured_seconds;

// Aplica un PATCH como lo haría el backend.
export function patchMockBlock(id: string, patch: BlockPatch): MockResult<MockBlock> {
  const block = pendingBlock(id);
  if ('message' in block) return block;
  if (patch.adjusted_seconds !== undefined && !patch.adjust_reason?.trim()) {
    return fail(400, 'Ajustar el tiempo exige un motivo');
  }

  Object.assign(block, patch);
  if (patch.client_id !== undefined) {
    block.client_name = mockClients.find((c) => c.id === patch.client_id)?.name ?? null;
  }
  if (patch.process_id !== undefined) {
    const proc = mockProcesses.find((p) => p.id === patch.process_id);
    if (proc) Object.assign(block, { process_name: proc.name, process_color: proc.color });
  }
  if (patch.adjusted_seconds !== undefined && block.origin === 'AUTO') block.origin = 'ADJUSTED';
  if (patch.is_rework === false) block.rework_cause = null;
  return { data: block };
}

// Confirma unos bloques o todos los pendientes del día. Como el backend, también los "Sin
// clasificar": la web avisa antes de confirmarlos.
export function confirmMockBlocks(input: ConfirmInput): MockResult<MockBlock[]> {
  const targets =
    'date' in input
      ? blocksOf(input.date).filter((b) => b.status === 'PENDING')
      : input.ids.map((id) => findBlock(id)).filter((b) => b?.status === 'PENDING');
  const blocks = targets as MockBlock[];
  for (const b of blocks) b.status = 'CONFIRMED';
  return { data: blocks };
}

// Une 2 o más bloques pendientes del mismo día en el primero: suma los tiempos y las herramientas.
export function mergeMockBlocks(ids: string[]): MockResult<MockBlock> {
  if (ids.length < 2) return fail(400, 'Para unir se necesitan 2 bloques o más');
  const blocks: MockBlock[] = [];
  for (const id of ids) {
    const block = pendingBlock(id);
    if ('message' in block) return block;
    blocks.push(block);
  }
  const [first, ...rest] = blocks;
  if (rest.some((b) => b.date !== first.date)) return fail(400, 'Los bloques son de otro día');

  const adjusted = blocks.some((b) => b.adjusted_seconds !== null);
  const measured = blocks.reduce((sum, b) => sum + b.measured_seconds, 0);
  const total = blocks.reduce((sum, b) => sum + effective(b), 0);
  first.measured_seconds = measured;
  first.adjusted_seconds = adjusted ? total : null;
  first.adjust_reason = adjusted ? 'Unión de bloques con tiempo ajustado' : null;
  if (adjusted && first.origin === 'AUTO') first.origin = 'ADJUSTED';
  first.tools = [...new Set(blocks.flatMap((b) => b.tools))];
  store.set(
    first.date,
    blocksOf(first.date).filter((b) => !rest.includes(b)),
  );
  return { data: first };
}

// Separa `seconds` del bloque en uno nuevo con otro cliente y proceso. El total no cambia.
export function splitMockBlock(id: string, input: SplitInput): MockResult<MockBlock[]> {
  const block = pendingBlock(id);
  if ('message' in block) return block;
  if (input.seconds <= 0 || input.seconds >= effective(block)) {
    return fail(400, 'La parte nueva debe durar menos que el bloque');
  }

  if (block.adjusted_seconds !== null) block.adjusted_seconds -= input.seconds;
  else block.measured_seconds -= input.seconds;
  const part = makeBlock(nextId(block.date), block.date, {
    client: input.client_id,
    process: input.process_id,
    measured_seconds: input.seconds,
    tools: block.tools,
    origin: block.origin,
  });
  blocksOf(block.date).push(part);
  return { data: [block, part] };
}

export function discardMockBlock(id: string): MockResult<MockBlock> {
  const block = pendingBlock(id);
  if ('message' in block) return block;
  block.status = 'DISCARDED';
  return { data: block };
}

export function createManualMockBlock(input: ManualBlockInput): MockResult<MockBlock> {
  // El contrato acepta la duración como `seconds` (web) o `duration_seconds` (agente).
  const seconds = input.seconds ?? input.duration_seconds ?? 0;
  if (seconds <= 0) return fail(400, 'La duración debe ser mayor a cero');
  if (!mockClients.some((c) => c.id === input.client_id)) return fail(400, 'Falta el cliente');
  if (!mockProcesses.some((p) => p.id === input.process_id)) return fail(400, 'Falta la actividad');

  const block = makeBlock(nextId(input.date), input.date, {
    client: input.client_id,
    process: input.process_id,
    measured_seconds: seconds,
    tools: [],
    origin: 'MANUAL',
    notes: input.notes?.trim() || null,
  });
  blocksOf(input.date).push(block);
  return { data: block };
}

// Ventanas de ejemplo por herramienta, para la trazabilidad de un bloque.
const sampleWindows: Record<string, (client: string) => ActivityEvent['window']> = {
  'EXCEL.EXE': (c) => ({
    process_name: 'EXCEL.EXE',
    window_title: `Prenomina_${c}.xlsx - Excel`,
    file_path: `Z:\\Clientes\\${c}\\2026\\12_Diciembre\\Prenomina_${c}.xlsx`,
  }),
  'NOI.exe': (c) => ({
    process_name: 'NOI.exe',
    window_title: `Aspel NOI 11.0 - Empresa 04 - ${c}`,
  }),
  'COI.exe': (c) => ({
    process_name: 'COI.exe',
    window_title: `Aspel COI 10.0 - Empresa 04 - ${c}`,
  }),
  'chrome.exe': () => ({
    process_name: 'chrome.exe',
    window_title: 'Portal SAT - Google Chrome',
    url: 'https://www.sat.gob.mx/portal/public/tramites',
    tab_title: 'Portal SAT',
  }),
  'WhatsApp.exe': () => ({ process_name: 'WhatsApp.exe', window_title: 'WhatsApp' }),
};

// Reparte el tiempo medido del bloque entre sus herramientas, una tras otra.
export function mockBlockEvents(block: MockBlock): ActivityEvent[] {
  const index = Number(block.id.split('-').at(-1));
  const slice = Math.floor(block.measured_seconds / block.tools.length);
  const clientTag = (block.client_name ?? 'SIN_CLIENTE').toUpperCase().replaceAll(' ', '_');
  let start = Date.parse(`${block.date}T14:00:00Z`) + index * 3600_000;

  return block.tools.map((tool, i) => {
    const window = sampleWindows[tool]?.(clientTag);
    const event: ActivityEvent = {
      event_id: `00000000-0000-4000-8000-${String(index * 10 + i).padStart(12, '0')}`,
      kind: window ? 'window' : block.origin === 'MANUAL' ? 'manual' : 'external',
      started_at: new Date(start).toISOString().replace('.000Z', 'Z'),
      ended_at: new Date(start + slice * 1000).toISOString().replace('.000Z', 'Z'),
      ...(window ? { window } : { note: tool }),
    } as ActivityEvent;
    start += slice * 1000;
    return event;
  });
}

// Tramos con hora del día: los bloques no manuales uno tras otro desde las 9:00 (hora del
// despacho), con 10 minutos entre ellos.
export function mockTimeline(
  date: string,
): { block_id: string; started_at: string; ended_at: string }[] {
  let start = Date.parse(`${date}T15:00:00Z`);
  return blocksOf(date)
    .filter((b) => b.status !== 'DISCARDED' && b.origin !== 'MANUAL')
    .map((b) => {
      const span = {
        block_id: b.id,
        started_at: new Date(start).toISOString().replace('.000Z', 'Z'),
        ended_at: new Date(start + b.measured_seconds * 1000).toISOString().replace('.000Z', 'Z'),
      };
      start += (b.measured_seconds + 600) * 1000;
      return span;
    });
}

// Ajustes del despacho, en memoria. Los mismos límites que el agente (AgentConfig::idle_threshold).
const settings: Settings = {
  idle_threshold_minutes: 5,
  workday_hours: 8,
  capture_schedule: { days: [1, 2, 3, 4, 5], start: '08:00', end: '19:00' },
  retention_days: 90,
  privacy_notice: {
    firm_name: 'Despacho Demo',
    address: 'Av. Reforma 1, Ciudad de México',
    contact_email: 'privacidad@despacho.test',
    full_notice_url: '',
  },
  ai_shared: true,
  ai_daily_limit: 50,
};

export function updateMockSettings(input: Settings): MockResult<Settings> {
  const { idle_threshold_minutes: idle, workday_hours: hours, capture_schedule } = input;
  const { retention_days: retention } = input;
  if (!Number.isInteger(idle) || idle < 1 || idle > 10)
    return fail(400, 'El umbral de inactividad va de 1 a 10 minutos');
  if (!(hours >= 1 && hours <= 12)) return fail(400, 'La jornada va de 1 a 12 horas');
  const { days, start, end } = capture_schedule;
  if (days.length === 0) return fail(400, 'Elige al menos un día');
  if (end !== '00:00' && end <= start)
    return fail(400, 'El horario debe terminar después de la hora de inicio');
  if (!Number.isInteger(retention) || retention < 30 || retention > 1825)
    return fail(400, 'El detalle se conserva de 30 a 1825 días');
  if (!Number.isInteger(input.ai_daily_limit) || input.ai_daily_limit < 1)
    return fail(400, 'El tope diario va de 1 a 1000 consultas');
  Object.assign(settings, input);
  return { data: { ...settings } };
}

let mockAvatar: string | null = null;

// Aviso de privacidad: se acepta una vez por usuario y versión, y se recuerda en este navegador.
const PRIVACY_KEY = 'mock.privacy';

export function mockPrivacy(userId: string, accept?: string): MockResult<PrivacyStatus> {
  const { firm_name, address, contact_email, full_notice_url } = settings.privacy_notice;
  if (!firm_name || !address || !contact_email)
    return accept
      ? fail(409, 'El aviso de privacidad cambió; léelo otra vez')
      : { data: { notice: null, accepted_at: null } };
  const version = [firm_name, address, contact_email, full_notice_url].join('|');
  if (accept !== undefined && accept !== version)
    return fail(409, 'El aviso de privacidad cambió; léelo otra vez');

  const accepted = JSON.parse(localStorage.getItem(PRIVACY_KEY) ?? '{}') as Record<string, string>;
  const key = `${userId}|${version}`;
  if (accept && !accepted[key]) {
    accepted[key] = new Date().toISOString();
    localStorage.setItem(PRIVACY_KEY, JSON.stringify(accepted));
  }
  return {
    data: {
      notice: {
        version,
        text: `${firm_name}, con domicilio en ${address}, registra el programa, la ventana, el archivo y la página que usa, solo dentro del horario de captura, y su inactividad. No toma capturas de pantalla, no registra teclas ni lee el contenido de sus archivos o mensajes. Para limitar el uso de sus datos escriba a ${contact_email}.`,
        full_notice_url: full_notice_url || null,
      },
      accepted_at: accepted[key] ?? null,
    },
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const reply = <T>(result: MockResult<T>) =>
  'data' in result ? json(result.data) : json({ message: result.message }, result.status);

// Responde en lugar del backend. Lo que no está simulado responde 404.
export const mockMiddleware: Middleware = {
  async onRequest({ request, schemaPath, params }) {
    const route = `${request.method} ${schemaPath}`;
    const id = String(params?.path?.id ?? '');
    const query = new URL(request.url, 'http://localhost').searchParams;
    const token = request.headers.get('Authorization')?.replace('Bearer ', '');
    const user = mockUsers.find((u) => `mock-${u.id}` === token);

    switch (route) {
      case 'POST /auth/login': {
        const { email, password } = (await request.json()) as { email: string; password: string };
        const session = mockLogin(email, password);
        return session
          ? json({ access_token: session.token, user: session.user })
          : json({ message: 'Correo o contraseña incorrectos' }, 401);
      }
      case 'POST /auth/web-code/exchange': {
        // En la simulación, /acceso#code=demo entra como Contador 1.
        const { code } = (await request.json()) as { code: string };
        const session = code === 'demo' ? mockLogin('contador1') : null;
        return session
          ? json({ access_token: session.token, user: session.user })
          : json({ message: 'El enlace venció; ábrelo otra vez desde la bandeja' }, 401);
      }
      case 'GET /me':
        return user ? json(user) : json({ message: 'Sin sesión' }, 401);
      case 'GET /avatars':
        return json(user && mockAvatar ? [{ user_id: user.id, image: mockAvatar }] : []);
      case 'GET /me/avatar':
        return json({ image: mockAvatar });
      case 'PUT /me/avatar':
        mockAvatar = (await request.json()).image;
        return json({ image: mockAvatar });
      case 'DELETE /me/avatar':
        mockAvatar = null;
        return json({ image: null });
      case 'GET /me/privacy':
        return user ? reply(mockPrivacy(user.id)) : json({ message: 'Sin sesión' }, 401);
      case 'POST /me/privacy':
        return user
          ? reply(mockPrivacy(user.id, (await request.json()).version))
          : json({ message: 'Sin sesión' }, 401);
      case 'POST /me/telegram-link':
        return json(
          { code: 'K7MQ2X', expires_at: new Date(Date.now() + 10 * 60_000).toISOString() },
          201,
        );
      case 'GET /blocks':
        return json(blocksOf(query.get('date') ?? todayInMexico()));
      case 'GET /blocks/users':
        return json(mockUsers.map(({ id, name }) => ({ id, name })));
      case 'GET /blocks/timeline':
        return json(mockTimeline(query.get('date') ?? todayInMexico()));
      case 'PATCH /blocks/{id}':
        return reply(patchMockBlock(id, await request.json()));
      case 'POST /blocks':
        return reply(createManualMockBlock(await request.json()));
      case 'POST /blocks/confirm':
        return reply(confirmMockBlocks(await request.json()));
      case 'POST /blocks/merge':
        return reply(mergeMockBlocks((await request.json()).ids));
      case 'POST /blocks/{id}/split':
        return reply(splitMockBlock(id, await request.json()));
      case 'POST /blocks/{id}/discard':
        return reply(discardMockBlock(id));
      case 'GET /blocks/{id}/events': {
        const block = findBlock(id);
        return block ? json(mockBlockEvents(block)) : json({ message: 'No existe' }, 404);
      }
      case 'GET /catalog/clients':
        return json(mockClients);
      case 'GET /catalog/processes':
        return json(mockProcesses);
      case 'GET /settings':
        return json(settings);
      case 'PUT /settings':
        return reply(updateMockSettings(await request.json()));
      default:
        return json({ message: `Sin simulación para ${route}` }, 404);
    }
  },
};
