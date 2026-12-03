import type { Middleware } from 'openapi-fetch';
import { describe, expect, it } from 'vitest';
import { type MockBlock, mockMiddleware } from './mock';

type Params = Parameters<NonNullable<Middleware['onRequest']>>[0];

async function call(method: string, schemaPath: string, query = '', body?: unknown) {
  const request = new Request(`http://localhost/api${schemaPath}${query}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const response = (await mockMiddleware.onRequest?.({
    request,
    schemaPath,
  } as Params)) as Response;
  return { status: response.status, body: await response.json() };
}

describe('simulación de la API', () => {
  it('un día trae 10 bloques, 2 "Sin clasificar"', async () => {
    const { status, body } = await call('GET', '/blocks', '?date=2026-12-03');
    const blocks = body as MockBlock[];
    expect(status).toBe(200);
    expect(blocks).toHaveLength(10);
    expect(blocks.filter((b) => b.client_id === null)).toHaveLength(2);
    expect(blocks.every((b) => b.date === '2026-12-03')).toBe(true);
  });

  it('el login con demo123 devuelve token y usuario', async () => {
    const { status, body } = await call('POST', '/auth/login', '', {
      email: 'contador1',
      password: 'demo123',
    });
    expect(status).toBe(200);
    expect(body.user.role).toBe('OPERATOR');
    expect(body.access_token).toBe('mock-u-contador1');
  });

  it('con contraseña incorrecta responde 401', async () => {
    const { status } = await call('POST', '/auth/login', '', {
      email: 'contador1',
      password: 'otra',
    });
    expect(status).toBe(401);
  });

  it('lo que no está simulado responde 404', async () => {
    expect((await call('GET', '/reports/profitability')).status).toBe(404);
  });
});
