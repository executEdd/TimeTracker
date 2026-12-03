// Simulación de altas y cambios del catálogo (B7 de Dev 3) para trabajar sin backend (VITE_MOCK=1).
// Cambia las mismas listas que usa la Revisión diaria, así que un cliente nuevo aparece ahí también.
import type { Middleware } from 'openapi-fetch';
import { type MockClient, type MockProcess, mockClients, mockProcesses } from './mock';
import type { ClientInput, ProcessInput } from './provisional';

type Result<T> = { data: T } | { status: number; message: string };
const fail = (status: number, message: string) => ({ status, message });

// RFC de persona moral (12) o física (13).
const RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}$/;

// Una regla (alias, carpeta, empresa, ejecutable) solo puede apuntar a un cliente o proceso:
// si dos la tuvieran, la clasificación no sabría a cuál asignar.
const RULES = {
  aliases: 'El alias',
  folder_paths: 'La carpeta',
  aspel_companies: 'La empresa de Aspel',
  executables: 'El ejecutable',
} as const;

type Item = MockClient | MockProcess;

function clean<T extends Item>(input: Partial<T>): Partial<T> {
  const out: Record<string, unknown> = { ...input };
  for (const [key, value] of Object.entries(out)) {
    if (typeof value === 'string') out[key] = value.trim();
    if (Array.isArray(value))
      out[key] = [...new Set(value.map((v) => String(v).trim()).filter(Boolean))];
  }
  return out as Partial<T>;
}

function conflict<T extends Item>(list: T[], id: string | null, item: Partial<T>): string | null {
  const name = item.name?.toLowerCase();
  const others = list.filter((o) => o.id !== id);
  if (name !== undefined && others.some((o) => o.name.toLowerCase() === name))
    return `Ya existe "${item.name}"`;
  for (const [key, label] of Object.entries(RULES)) {
    for (const value of (item as Record<string, string[] | undefined>)[key] ?? []) {
      const owner = others.find((o) =>
        ((o as unknown as Record<string, string[] | undefined>)[key] ?? []).some(
          (v) => v.toLowerCase() === value.toLowerCase(),
        ),
      );
      if (owner) return `${label} "${value}" ya es de ${owner.name}`;
    }
  }
  return null;
}

function save<T extends Item>(
  list: T[],
  prefix: string,
  id: string | null,
  input: Partial<T>,
): Result<T> {
  const item = clean(input);
  if (item.name !== undefined && !item.name) return fail(400, 'Falta el nombre');
  if ('rfc' in item && !RFC.test(String(item.rfc).toUpperCase())) return fail(400, 'RFC inválido');
  if ('rfc' in item) Object.assign(item, { rfc: String(item.rfc).toUpperCase() });
  const message = conflict(list, id, item);
  if (message) return fail(409, message);

  if (id === null) {
    const created = { ...item, id: `${prefix}-nuevo-${list.length + 1}` } as T;
    list.push(created);
    return { data: created };
  }
  const current = list.find((o) => o.id === id);
  if (!current) return fail(404, 'No existe');
  Object.assign(current, item);
  return { data: current };
}

export const saveMockClient = (id: string | null, input: Partial<ClientInput>) =>
  save<MockClient>(mockClients, 'c', id, input);

export const saveMockProcess = (id: string | null, input: Partial<ProcessInput>) =>
  save<MockProcess>(mockProcesses, 'p', id, input);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const reply = <T>(result: Result<T>) =>
  'data' in result ? json(result.data) : json({ message: result.message }, result.status);

export const mockCatalogMiddleware: Middleware = {
  async onRequest({ request, schemaPath, params }) {
    const id = params?.path?.id ? String(params.path.id) : null;
    switch (`${request.method} ${schemaPath}`) {
      case 'POST /catalog/clients':
      case 'PATCH /catalog/clients/{id}':
        return reply(saveMockClient(id, await request.json()));
      case 'POST /catalog/processes':
      case 'PATCH /catalog/processes/{id}':
        return reply(saveMockProcess(id, await request.json()));
      default:
        return undefined;
    }
  },
};
