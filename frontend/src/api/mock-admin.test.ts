import { describe, expect, it } from 'vitest';
import {
  createMockRate,
  createMockUser,
  deleteMockRate,
  mockAdminMiddleware,
  setMockUserCost,
} from './mock-admin';

const call = (path: string, token: string) =>
  mockAdminMiddleware.onRequest?.({
    request: new Request(`http://localhost/api${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
    schemaPath: path,
    params: {},
  } as never) as Promise<Response>;

describe('usuarios (simulación)', () => {
  it('un contador recibe 403 en /users', async () => {
    expect((await call('/users', 'mock-u-contador1')).status).toBe(403);
  });

  it('el administrador ve los usuarios con su costo', async () => {
    const users = await (await call('/users', 'mock-u-admin')).json();
    expect(users).toContainEqual(
      expect.objectContaining({ id: 'u-contador1', hourly_cost: 280, active: true }),
    );
  });

  it('no deja dos usuarios con el mismo correo', () => {
    const input = {
      name: 'X',
      email: 'CONTADOR1@despacho.test',
      role: 'OPERATOR',
      password: 'secreta',
    } as const;
    expect(createMockUser(input)).toMatchObject({ status: 409 });
  });

  it('el costo por hora debe ser mayor a cero', () => {
    expect(setMockUserCost('u-contador1', 0)).toMatchObject({ status: 400 });
  });
});

describe('tarifas (simulación)', () => {
  it('una tarifa nueva cierra la vigente el día anterior', async () => {
    const created = createMockRate({
      client_id: 'c-luis',
      hourly_rate: 750,
      valid_from: '2026-07-01',
    });
    expect(created).toMatchObject({ data: { valid_to: null, client_name: 'Luis Fernández' } });
    const rates = await (await call('/rates', 'mock-u-admin')).json();
    expect(rates).toContainEqual(
      expect.objectContaining({ id: 'r-luis-2026', valid_to: '2026-06-30' }),
    );
  });

  it('rechaza una tarifa que se traslapa con otra del mismo cliente', () => {
    const rate = {
      client_id: 'c-planeta',
      hourly_rate: 300,
      valid_from: '2025-06-01',
      valid_to: '2025-08-31',
    };
    expect(createMockRate(rate)).toMatchObject({ status: 409 });
  });

  it('acepta un periodo libre y se puede eliminar', () => {
    const rate = {
      client_id: 'c-planeta',
      hourly_rate: 200,
      valid_from: '2024-01-01',
      valid_to: '2024-12-31',
    };
    const created = createMockRate(rate);
    if (!('data' in created)) throw new Error(created.message);
    expect(deleteMockRate(created.data.id)).toMatchObject({ data: { id: created.data.id } });
  });
});
