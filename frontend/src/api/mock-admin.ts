// Simulación de usuarios, costos y tarifas (B7 de Dev 3) para trabajar sin backend (VITE_MOCK=1).
// Solo Administrador y Superusuario: los demás reciben 403. Los cambios duran hasta recargar.
import type { Middleware } from 'openapi-fetch';
import { mockClients, mockUsers } from './mock';
import { mockClientRates, mockUserCosts } from './mock-reports';
import type { ClientRate, NewRateInput, NewUserInput, UserPatch, UserRow } from './provisional';

type Result<T> = { data: T } | { status: number; message: string };
const fail = (status: number, message: string) => ({ status, message });

const users: UserRow[] = mockUsers.map((u) => ({
  ...u,
  active: true,
  hourly_cost: mockUserCosts[u.id] ?? null,
}));

const clientName = (id: string) => mockClients.find((c) => c.id === id)?.name ?? '';

// Una tarifa vigente por cliente desde enero; Planeta, además, con la de 2025 ya cerrada.
const rates: ClientRate[] = [
  {
    id: 'r-planeta-2025',
    client_id: 'c-planeta',
    client_name: 'Planeta',
    hourly_rate: 240,
    valid_from: '2025-01-01',
    valid_to: '2025-12-31',
  },
  ...Object.entries(mockClientRates).map(([client_id, hourly_rate]) => ({
    id: `r-${client_id.slice(2)}-2026`,
    client_id,
    client_name: clientName(client_id),
    hourly_rate,
    valid_from: '2026-01-01',
    valid_to: null,
  })),
];
let nextRate = 1;
let nextUser = 1;

export function createMockUser(input: NewUserInput): Result<UserRow> {
  const email = input.email.trim().toLowerCase();
  if (!input.name.trim() || !email) return fail(400, 'Faltan el nombre o el correo');
  if (input.password.length < 6) return fail(400, 'La contraseña debe tener al menos 6 caracteres');
  if (users.some((u) => u.email === email)) return fail(409, 'Ya existe un usuario con ese correo');
  const user: UserRow = {
    id: `u-nuevo-${nextUser++}`,
    name: input.name.trim(),
    email,
    role: input.role,
    active: true,
    hourly_cost: null,
  };
  users.push(user);
  return { data: user };
}

export function patchMockUser(id: string, patch: UserPatch): Result<UserRow> {
  const user = users.find((u) => u.id === id);
  if (!user) return fail(404, 'No existe el usuario');
  Object.assign(user, patch);
  return { data: user };
}

export function setMockUserCost(id: string, hourly_cost: number): Result<UserRow> {
  const user = users.find((u) => u.id === id);
  if (!user) return fail(404, 'No existe el usuario');
  if (!(hourly_cost > 0)) return fail(400, 'El costo por hora debe ser mayor a cero');
  user.hourly_cost = hourly_cost;
  return { data: user };
}

// Las tarifas de un mismo cliente no se traslapan. Supuesto: si la nueva empieza después de la
// vigente (sin fin), la vigente se cierra el día anterior; cualquier otro cruce se rechaza.
export function createMockRate(input: NewRateInput): Result<ClientRate> {
  const to = input.valid_to || null;
  if (!mockClients.some((c) => c.id === input.client_id)) return fail(400, 'Falta el cliente');
  if (!(input.hourly_rate > 0)) return fail(400, 'La tarifa debe ser mayor a cero');
  if (to && to < input.valid_from) return fail(400, 'La fecha final es anterior a la inicial');

  const sameClient = rates.filter((r) => r.client_id === input.client_id);
  const open = sameClient.find((r) => r.valid_to === null && r.valid_from < input.valid_from);
  const overlaps = sameClient.some(
    (r) =>
      r !== open &&
      r.valid_from <= (to ?? '9999-12-31') &&
      input.valid_from <= (r.valid_to ?? '9999-12-31'),
  );
  if (overlaps) return fail(409, 'Se traslapa con otra tarifa de este cliente');

  if (open) open.valid_to = dayBefore(input.valid_from);
  const rate: ClientRate = {
    id: `r-nueva-${nextRate++}`,
    client_id: input.client_id,
    client_name: clientName(input.client_id),
    hourly_rate: input.hourly_rate,
    valid_from: input.valid_from,
    valid_to: to,
  };
  rates.push(rate);
  return { data: rate };
}

export function deleteMockRate(id: string): Result<ClientRate> {
  const index = rates.findIndex((r) => r.id === id);
  if (index < 0) return fail(404, 'No existe la tarifa');
  return { data: rates.splice(index, 1)[0] };
}

function dayBefore(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const reply = <T>(result: Result<T>) =>
  'data' in result ? json(result.data) : json({ message: result.message }, result.status);

export const mockAdminMiddleware: Middleware = {
  async onRequest({ request, schemaPath, params }) {
    if (!schemaPath.startsWith('/users') && !schemaPath.startsWith('/rates')) return undefined;
    const token = request.headers.get('Authorization')?.replace('Bearer ', '');
    const me = mockUsers.find((u) => `mock-${u.id}` === token);
    if (!me) return json({ message: 'Sin sesión' }, 401);
    if (me.role !== 'ADMIN' && me.role !== 'SUPERUSER')
      return json({ message: 'Sin permiso' }, 403);

    const id = String(params?.path?.id ?? '');
    switch (`${request.method} ${schemaPath}`) {
      case 'GET /users':
        return json(users);
      case 'POST /users':
        return reply(createMockUser(await request.json()));
      case 'PATCH /users/{id}':
        return reply(patchMockUser(id, await request.json()));
      case 'PUT /users/{id}/cost':
        return reply(setMockUserCost(id, (await request.json()).hourly_cost));
      case 'GET /rates':
        return json(rates);
      case 'POST /rates':
        return reply(createMockRate(await request.json()));
      case 'DELETE /rates/{id}':
        return reply(deleteMockRate(id));
      default:
        return undefined;
    }
  },
};
