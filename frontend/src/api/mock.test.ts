import type { Middleware } from 'openapi-fetch';
import { describe, expect, it } from 'vitest';
import {
  type MockBlock,
  mockBlockEvents,
  mockBlocks,
  mockMiddleware,
  patchMockBlock,
} from './mock';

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

  it('reasignar un "Sin clasificar" pone el nombre del cliente', () => {
    const block = mockBlocks('2026-12-10').find((b) => b.client_id === null) as MockBlock;
    const result = patchMockBlock(block.id, { client_id: 'c-planeta' });
    expect('block' in result && result.block.client_name).toBe('Planeta');
  });

  it('ajustar el tiempo exige motivo y deja el origen como Ajustado', () => {
    const id = 'b-2026-12-11-1';
    expect(patchMockBlock(id, { adjusted_seconds: 600 })).toMatchObject({ status: 400 });

    const result = patchMockBlock(id, { adjusted_seconds: 600, adjust_reason: 'Olvidé pausar' });
    expect('block' in result && result.block).toMatchObject({
      adjusted_seconds: 600,
      origin: 'ADJUSTED',
    });
  });

  it('un bloque confirmado no se edita', () => {
    const confirmed = mockBlocks('2026-12-12').find((b) => b.status === 'CONFIRMED') as MockBlock;
    expect(patchMockBlock(confirmed.id, { client_id: 'c-bs' })).toMatchObject({ status: 409 });
  });

  it('quitar el reproceso borra la causa', () => {
    const id = 'b-2026-12-13-2';
    patchMockBlock(id, { is_rework: true, rework_cause: 'FIRM' });
    const result = patchMockBlock(id, { is_rework: false });
    expect('block' in result && result.block.rework_cause).toBeNull();
  });

  it('la trazabilidad reparte el tiempo medido entre las herramientas', () => {
    const block = mockBlocks('2026-12-03')[0];
    const events = mockBlockEvents(block);
    expect(events.map((e) => e.window?.process_name)).toEqual(block.tools);
    const total = events.reduce(
      (sum, e) => sum + (Date.parse(e.ended_at) - Date.parse(e.started_at)) / 1000,
      0,
    );
    expect(total).toBe(block.measured_seconds);
  });

  it('lo que no está simulado responde 404', async () => {
    expect((await call('GET', '/reports/profitability')).status).toBe(404);
  });
});
