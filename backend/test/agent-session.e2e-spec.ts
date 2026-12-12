// Una cuenta, un agente, y la web unida a la sesión del agente. Requiere la base migrada.
// Usa una cuenta propia, porque cerrar sesión en el agente invalida todos los tokens de la cuenta
// y las demás pruebas corren en paralelo con las cuentas del seed.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { hash } from 'bcryptjs';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma.service';

const EMAIL = 'e2e-agente@timetracker.test';
const OTHER = 'e2e-agente-otro@timetracker.test';
const PASSWORD = 'prueba-agente';

type Reply = {
  access_token: string;
  code: string;
  message: string;
  user: { email: string };
  held_by: unknown;
};

describe('una cuenta, un agente', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  const agentA = randomUUID();
  const agentB = randomUUID();

  const cleanup = async () => {
    const users = await prisma.user.findMany({ where: { email: { in: [EMAIL, OTHER] } } });
    const ids = users.map((u) => u.id);
    await prisma.agentSession.deleteMany({ where: { userId: { in: ids } } });
    await prisma.webLoginCode.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // Aquí se entra más de 10 veces con la misma cuenta; el límite se prueba en security.e2e-spec.ts.
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0);
    base = await app.getUrl();
    prisma = app.get(PrismaService);
    await cleanup();
    const passwordHash = await hash(PASSWORD, 4);
    await prisma.user.createMany({
      data: [
        { name: 'E2E Agente', email: EMAIL, passwordHash },
        { name: 'E2E Otro', email: OTHER, passwordHash },
      ],
    });
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const call = async (method: string, path: string, body?: unknown, token?: string) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : {}) as Reply };
  };

  const agentLogin = (agentId: string, email = EMAIL, password = PASSWORD) =>
    call('POST', '/auth/agent/login', {
      email,
      password,
      agent_id: agentId,
      machine: 'TT-SERVER',
      windows_user: agentId === agentA ? 'PEDRO' : 'LUISA',
    });
  const webLogin = (email = EMAIL) => call('POST', '/auth/login', { email, password: PASSWORD });
  const me = (token: string) => call('GET', '/me', undefined, token);
  const ingest = (token: string) =>
    call('POST', '/ingest/events', { batch_id: randomUUID(), events: [] }, token);

  it('la sesión 2 no entra con la cuenta que tiene abierta la sesión 1, hasta que la cierra', async () => {
    const a = await agentLogin(agentA);
    expect(a.status).toBe(200);

    // Otra instalación: 409 con dónde está abierta. Con contraseña incorrecta, 401 (no se revela).
    const b = await agentLogin(agentB);
    expect(b.status).toBe(409);
    expect(b.body.held_by).toMatchObject({ machine: 'TT-SERVER', windows_user: 'PEDRO' });
    expect(b.body.message).toContain('PEDRO');
    expect((await agentLogin(agentB, EMAIL, 'mala')).status).toBe(401);

    // La misma instalación vuelve a entrar (token vencido, reinicio del agente).
    const again = await agentLogin(agentA);
    expect(again.status).toBe(200);

    // La web sigue entrando con contraseña y no aparta la cuenta.
    const web = await webLogin();
    expect(web.status).toBe(200);
    expect((await agentLogin(agentB)).status).toBe(409);

    // "Ver mi día": el código entra una sola vez.
    const code = await call('POST', '/auth/agent/web-code', undefined, again.body.access_token);
    expect(code.status).toBe(200);
    const exchanged = await call('POST', '/auth/web-code/exchange', { code: code.body.code });
    expect(exchanged.status).toBe(200);
    expect(exchanged.body.user.email).toBe(EMAIL);
    expect((await me(exchanged.body.access_token)).status).toBe(200);
    expect((await call('POST', '/auth/web-code/exchange', { code: code.body.code })).status).toBe(
      401,
    );

    // Un token de la web no pide códigos ni cierra la sesión de la cuenta.
    expect(
      (await call('POST', '/auth/agent/web-code', undefined, web.body.access_token)).status,
    ).toBe(401);
    expect(
      (await call('POST', '/auth/agent/logout', undefined, web.body.access_token)).status,
    ).toBe(403);

    // Cerrar sesión en el agente cierra todo: web (con código y con contraseña) y agente.
    const otherWeb = await webLogin(OTHER);
    expect(
      (await call('POST', '/auth/agent/logout', undefined, again.body.access_token)).status,
    ).toBe(204);
    expect((await me(exchanged.body.access_token)).status).toBe(401);
    expect((await me(web.body.access_token)).status).toBe(401);
    expect((await ingest(again.body.access_token)).status).toBe(401);
    expect((await me(otherWeb.body.access_token)).status).toBe(200);

    // Ya libre: entra la sesión 2, y la web vuelve a entrar con contraseña.
    const b2 = await agentLogin(agentB);
    expect(b2.status).toBe(200);
    expect((await ingest(b2.body.access_token)).status).not.toBe(401);
    expect((await webLogin()).status).toBe(200);
  });

  it('el token del agente dura 30 días y el de la web, 12 horas', async () => {
    const hours = (token: string) => {
      const payload = Buffer.from(token.split('.')[1] ?? '', 'base64url').toString();
      const { iat, exp } = JSON.parse(payload) as { iat: number; exp: number };
      return (exp - iat) / 3600;
    };
    expect(hours((await agentLogin(agentB)).body.access_token)).toBe(30 * 24);
    expect(hours((await webLogin()).body.access_token)).toBe(12);
  });

  it('un código de "Ver mi día" vencido no sirve', async () => {
    await prisma.agentSession.deleteMany({ where: { user: { email: EMAIL } } });
    const a = await agentLogin(agentA);
    const code = await call('POST', '/auth/agent/web-code', undefined, a.body.access_token);
    await prisma.webLoginCode.updateMany({
      where: { user: { email: EMAIL } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await call('POST', '/auth/web-code/exchange', { code: code.body.code })).status).toBe(
      401,
    );
  });
});
