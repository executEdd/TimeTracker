// Simulación de la API para trabajar sin backend (VITE_MOCK=1). Los nombres salen del seed de
// CLAUDE.md. Los tipos son provisionales (docs/plan-hackathon.md, T0.2 y T0.3): cuando /blocks y
// /catalog estén en shared/api.openapi.yaml, se cambian por los de schema.d.ts.
import type { Middleware } from 'openapi-fetch';
import type { Session, SessionUser } from '../auth/session';

export interface MockClient {
  id: string;
  name: string;
  rfc: string;
}

export interface MockProcess {
  id: string;
  name: string;
  color: string;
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

export const mockClients: MockClient[] = [
  { id: 'c-bs', name: 'BS Ecológico', rfc: 'BEC1001011A1' },
  { id: 'c-planeta', name: 'Planeta', rfc: 'PLA1002022B2' },
  { id: 'c-renacido', name: 'Renacido', rfc: 'REN1003033C3' },
  { id: 'c-luis', name: 'Luis Fernández', rfc: 'FELU800101D4' },
  { id: 'c-veronica', name: 'Verónica Téllez', rfc: 'TEVE850202E5' },
];

export const mockProcesses: MockProcess[] = [
  { id: 'p-nominas', name: 'Nóminas', color: '#2563eb' },
  { id: 'p-impuestos', name: 'Impuestos', color: '#dc2626' },
  { id: 'p-facturacion', name: 'Facturación', color: '#16a34a' },
  { id: 'p-envio', name: 'Envío de información', color: '#9333ea' },
  { id: 'p-defensa', name: 'Defensa fiscal', color: '#ea580c' },
  { id: 'p-reunion', name: 'Reunión', color: '#0891b2' },
  { id: 'p-llamada', name: 'Llamada', color: '#ca8a04' },
  { id: 'p-visita', name: 'Visita de autoridad', color: '#4b5563' },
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
  { client: null, process: 'p-envio', measured_seconds: 900, tools: ['WhatsApp.exe'] },
  {
    client: 'c-renacido',
    process: 'p-nominas',
    measured_seconds: 2700,
    adjusted_seconds: 2400,
    adjust_reason: 'Dejé el archivo abierto a la hora de la comida',
    origin: 'ADJUSTED',
    tools: ['EXCEL.EXE', 'NOI.exe'],
  },
  { client: 'c-luis', process: 'p-reunion', measured_seconds: 3600, tools: ['Reunión'] },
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
    process: 'p-llamada',
    measured_seconds: 600,
    origin: 'MANUAL',
    notes: 'Llamada desde el celular',
    tools: ['Teléfono'],
  },
];

export function mockBlocks(date: string): MockBlock[] {
  return blockSeeds.map(({ client, process, ...seed }, i) => {
    const proc = mockProcesses.find((p) => p.id === process) as MockProcess;
    return {
      id: `b-${i + 1}`,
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
      ...seed,
    };
  });
}

// Inicia sesión en la simulación con el correo completo o solo el usuario (`contador1`).
export function mockLogin(login: string, password = MOCK_PASSWORD): Session | null {
  const user = mockUsers.find((u) => u.email === login || u.email.split('@')[0] === login);
  return user && password === MOCK_PASSWORD ? { token: `mock-${user.id}`, user } : null;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });

// Responde en lugar del backend. Lo que no está simulado responde 404.
export const mockMiddleware: Middleware = {
  async onRequest({ request, schemaPath }) {
    const route = `${request.method} ${schemaPath}`;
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
      case 'GET /me':
        return user ? json(user) : json({ message: 'Sin sesión' }, 401);
      case 'GET /blocks':
        return json(mockBlocks(query.get('date') ?? today()));
      case 'GET /catalog/clients':
        return json(mockClients);
      case 'GET /catalog/processes':
        return json(mockProcesses);
      default:
        return json({ message: `Sin simulación para ${route}` }, 404);
    }
  },
};
