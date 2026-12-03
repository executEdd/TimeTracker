// Rutas que la web ya usa pero que todavía no están en shared/api.openapi.yaml (T0.2 de Dev 3).
// Mismo formato que genera openapi-typescript, para que `api` las acepte con tipos. Cuando lleguen
// al contrato y a schema.d.ts, se borra su entrada aquí (y este archivo cuando quede vacío).
import type { Role, SessionUser } from '../auth/session';
import type { MockBlock, MockClient, MockProcess } from './mock';
import type { components } from './schema';

export type Block = MockBlock;
export type Client = MockClient;
export type Process = MockProcess;
export type ActivityEvent = components['schemas']['ActivityEvent'];

// Lo que la web puede cambiar de un bloque con PATCH /blocks/{id}.
export interface BlockPatch {
  client_id?: string;
  process_id?: string;
  adjusted_seconds?: number;
  adjust_reason?: string;
  is_rework?: boolean;
  rework_cause?: 'CLIENT' | 'FIRM' | null;
  notes?: string | null;
}

// Actividad manual: POST /blocks.
export interface ManualBlockInput {
  client_id: string;
  process_id: string;
  date: string;
  seconds: number;
  notes?: string;
}

// Ajustes del despacho: GET y PUT /settings.
export interface Settings {
  idle_threshold_minutes: number;
  workday_hours: number;
}

// Catálogo: alta (POST) y cambios (PATCH) de clientes y procesos con sus reglas de clasificación.
export type ClientInput = Omit<Client, 'id'>;
export type ProcessInput = Omit<Process, 'id'>;

// Usuarios con su costo por hora (solo Administrador y Superusuario): /users.
export interface UserRow extends SessionUser {
  active: boolean;
  hourly_cost: number | null;
}

export interface NewUserInput {
  name: string;
  email: string;
  role: Role;
  password: string;
}

export type UserPatch = Partial<Pick<UserRow, 'name' | 'role' | 'active'>>;

// Tarifa por hora de un cliente con vigencia (valid_to null = vigente): /rates.
export interface ClientRate {
  id: string;
  client_id: string;
  client_name: string;
  hourly_rate: number;
  valid_from: string;
  valid_to: string | null;
}

export interface NewRateInput {
  client_id: string;
  hourly_rate: number;
  valid_from: string;
  valid_to?: string | null;
}

// Login: POST /auth/login.
export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResult {
  access_token: string;
  user: SessionUser;
}

// Confirmar unos bloques ({ids}) o todo el día ({date}): POST /blocks/confirm.
export type ConfirmInput = { ids: string[] } | { date: string };

// Parte nueva al dividir un bloque: POST /blocks/{id}/split.
export interface SplitInput {
  seconds: number;
  client_id: string;
  process_id: string;
}
// Reportes (spec §7, B8). Solo cuentan bloques confirmados; tiempos en segundos, dinero en MXN.
export interface ReportRange {
  from: string;
  to: string;
}

export interface ProfitabilityRow {
  client_id: string;
  client_name: string;
  seconds: number;
  cost: number;
  revenue: number;
  margin: number;
  margin_pct: number;
}

export type HoursGroup = 'client' | 'process' | 'user';

export interface HoursRow {
  id: string;
  name: string;
  seconds: number;
}

export interface TopActivityRow {
  process_id: string;
  process_name: string;
  process_color: string;
  seconds: number;
  by_user: { user_id: string; user_name: string; seconds: number }[];
}

export interface UnregisteredRow {
  user_id: string;
  user_name: string;
  date: string;
  registered_seconds: number;
  workday_seconds: number;
}

export interface ReworkRow {
  client_id: string;
  client_name: string;
  client_caused: number;
  firm_caused: number;
}

interface Json<T> {
  headers: { [name: string]: unknown };
  content: { 'application/json': T };
}

interface Operation<Query, Path, Response> {
  requestBody?: never;
  parameters: ([Query] extends [never] ? { query?: never } : { query: Query }) &
    ([Path] extends [never] ? { path?: never } : { path: Path }) & {
      header?: never;
      cookie?: never;
    };
  responses: { 200: Json<Response> };
}

// Igual que Operation, pero con cuerpo JSON obligatorio.
interface OperationWithBody<Query, Path, Body, Response>
  extends Omit<Operation<Query, Path, Response>, 'requestBody'> {
  requestBody: { content: { 'application/json': Body } };
}

interface PathItem {
  parameters: { query?: never; header?: never; path?: never; cookie?: never };
  get?: never;
  put?: never;
  post?: never;
  delete?: never;
  options?: never;
  head?: never;
  patch?: never;
  trace?: never;
}

export interface provisionalPaths {
  '/auth/login': Omit<PathItem, 'post'> & {
    post: OperationWithBody<never, never, LoginInput, LoginResult>;
  };
  '/blocks': Omit<PathItem, 'get' | 'post'> & {
    get: Operation<{ date: string }, never, Block[]>;
    post: OperationWithBody<never, never, ManualBlockInput, Block>;
  };
  '/blocks/confirm': Omit<PathItem, 'post'> & {
    post: OperationWithBody<never, never, ConfirmInput, Block[]>;
  };
  '/blocks/merge': Omit<PathItem, 'post'> & {
    post: OperationWithBody<never, never, { ids: string[] }, Block>;
  };
  '/blocks/{id}/split': Omit<PathItem, 'post'> & {
    post: OperationWithBody<never, { id: string }, SplitInput, Block[]>;
  };
  '/blocks/{id}/discard': Omit<PathItem, 'post'> & {
    post: Operation<never, { id: string }, Block>;
  };
  '/blocks/{id}': Omit<PathItem, 'patch'> & {
    patch: OperationWithBody<never, { id: string }, BlockPatch, Block>;
  };
  '/blocks/{id}/events': Omit<PathItem, 'get'> & {
    get: Operation<never, { id: string }, ActivityEvent[]>;
  };
  '/reports/profitability': Omit<PathItem, 'get'> & {
    get: Operation<ReportRange, never, ProfitabilityRow[]>;
  };
  '/reports/hours': Omit<PathItem, 'get'> & {
    get: Operation<ReportRange & { group_by: HoursGroup }, never, HoursRow[]>;
  };
  '/reports/top-activities': Omit<PathItem, 'get'> & {
    get: Operation<ReportRange, never, TopActivityRow[]>;
  };
  '/reports/unregistered': Omit<PathItem, 'get'> & {
    get: Operation<ReportRange, never, UnregisteredRow[]>;
  };
  '/reports/rework': Omit<PathItem, 'get'> & {
    get: Operation<ReportRange, never, ReworkRow[]>;
  };
  '/users': Omit<PathItem, 'get' | 'post'> & {
    get: Operation<never, never, UserRow[]>;
    post: OperationWithBody<never, never, NewUserInput, UserRow>;
  };
  '/users/{id}': Omit<PathItem, 'patch'> & {
    patch: OperationWithBody<never, { id: string }, UserPatch, UserRow>;
  };
  '/users/{id}/cost': Omit<PathItem, 'put'> & {
    put: OperationWithBody<never, { id: string }, { hourly_cost: number }, UserRow>;
  };
  '/rates': Omit<PathItem, 'get' | 'post'> & {
    get: Operation<never, never, ClientRate[]>;
    post: OperationWithBody<never, never, NewRateInput, ClientRate>;
  };
  '/rates/{id}': Omit<PathItem, 'delete'> & {
    delete: Operation<never, { id: string }, ClientRate>;
  };
  '/settings': Omit<PathItem, 'get' | 'put'> & {
    get: Operation<never, never, Settings>;
    put: OperationWithBody<never, never, Settings, Settings>;
  };
  '/catalog/clients': Omit<PathItem, 'get' | 'post'> & {
    get: Operation<never, never, Client[]>;
    post: OperationWithBody<never, never, ClientInput, Client>;
  };
  '/catalog/clients/{id}': Omit<PathItem, 'patch'> & {
    patch: OperationWithBody<never, { id: string }, Partial<ClientInput>, Client>;
  };
  '/catalog/processes': Omit<PathItem, 'get' | 'post'> & {
    get: Operation<never, never, Process[]>;
    post: OperationWithBody<never, never, ProcessInput, Process>;
  };
  '/catalog/processes/{id}': Omit<PathItem, 'patch'> & {
    patch: OperationWithBody<never, { id: string }, Partial<ProcessInput>, Process>;
  };
}
