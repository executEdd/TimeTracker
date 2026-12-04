import type { Middleware } from 'openapi-fetch';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSession, type Session, setSession } from '../auth/session';
import { useMemoryStorage } from '../test/memory-storage';
import { authMiddleware } from './client';
import { mockLogin } from './mock';

type Params = Parameters<NonNullable<Middleware['onResponse']>>[0];

const params = (schemaPath: string, status = 200) =>
  ({
    request: new Request(`http://localhost/api${schemaPath}`),
    response: new Response(null, { status }),
    schemaPath,
  }) as unknown as Params;

const assign = vi.fn();

beforeEach(() => {
  useMemoryStorage();
  assign.mockClear();
  vi.stubGlobal('window', { location: { assign } });
});

describe('middleware de autenticación', () => {
  it('agrega el token como Bearer', async () => {
    setSession(mockLogin('contador1') as Session);
    const p = params('/blocks');
    await authMiddleware.onRequest?.(p);
    expect(p.request.headers.get('Authorization')).toBe('Bearer mock-u-contador1');
  });

  it('sin sesión no agrega encabezado', async () => {
    const p = params('/blocks');
    await authMiddleware.onRequest?.(p);
    expect(p.request.headers.has('Authorization')).toBe(false);
  });

  it('con un 401 borra la sesión y manda al login', async () => {
    setSession(mockLogin('contador1') as Session);
    await authMiddleware.onResponse?.(params('/blocks', 401));
    expect(getSession()).toBeNull();
    expect(assign).toHaveBeenCalledWith('/login');
  });

  it('un 401 en el propio login no borra la sesión ni redirige', async () => {
    setSession(mockLogin('contador1') as Session);
    await authMiddleware.onResponse?.(params('/auth/login', 401));
    expect(getSession()).not.toBeNull();
    expect(assign).not.toHaveBeenCalled();
  });

  it('un enlace de "Ver mi día" vencido no borra la sesión que ya había', async () => {
    setSession(mockLogin('contador1') as Session);
    await authMiddleware.onResponse?.(params('/auth/web-code/exchange', 401));
    expect(getSession()).not.toBeNull();
    expect(assign).not.toHaveBeenCalled();
  });
});
