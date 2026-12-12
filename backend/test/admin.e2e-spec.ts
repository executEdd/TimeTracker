// Catálogo, usuarios, tarifas y ajustes (B7). Requiere la base migrada y con el seed.
import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma.service';

describe('administración (B7)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  const token: Record<string, string> = {};

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0);
    base = await app.getUrl();
    prisma = app.get(PrismaService);
    for (const who of ['contador1', 'admin']) {
      const res = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: `${who}@timetracker.test`, password: 'demo123' }),
      });
      token[who] = ((await res.json()) as { access_token: string }).access_token;
    }
  });

  afterAll(async () => {
    await prisma.client.deleteMany({ where: { name: { startsWith: 'E2E ' } } });
    await prisma.process.deleteMany({ where: { name: { startsWith: 'E2E ' } } });
    // Solo la suya: las demás suites corren en paralelo con otras cuentas e2e-.
    await prisma.user.deleteMany({ where: { email: 'e2e-user@timetracker.test' } });
    await prisma.setting.deleteMany();
    await app.close();
  });

  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token[who]}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };

  const client = {
    name: 'E2E Cliente',
    rfc: 'xaxx010101000',
    type: 'MORAL',
    active: true,
    responsible_user_id: null,
    aliases: ['E2EC', ' E2EC ', ''],
    folder_paths: ['Z:ClientesE2E'],
    aspel_companies: [],
  };

  it('un contador no puede dar de alta clientes', async () => {
    expect((await call('contador1', 'POST', '/catalog/clients', client)).status).toBe(403);
  });

  it('el admin da de alta y desactiva un cliente; el contador deja de verlo', async () => {
    const created = await call('admin', 'POST', '/catalog/clients', client);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ rfc: 'XAXX010101000', aliases: ['E2EC'], active: true });
    const id = created.body.id as string;
    await call('admin', 'PATCH', `/catalog/clients/${id}`, { active: false });
    const seen = (await call('contador1', 'GET', '/catalog/clients')).body as unknown as {
      id: string;
    }[];
    expect(seen.some((c) => c.id === id)).toBe(false);
  });

  it('un proceso nuevo toma el siguiente número', async () => {
    const res = await call('admin', 'POST', '/catalog/processes', {
      name: 'E2E Proceso',
      color: '#123456',
      executables: [],
      keywords: ['e2e'],
      url_patterns: [],
      is_external: false,
      active: true,
    });
    expect(res.body.code).toBe(15);
  });

  it('usuarios: alta, costo y correo repetido', async () => {
    const res = await call('admin', 'POST', '/users', {
      name: 'E2E Usuario',
      email: 'e2e-user@timetracker.test',
      role: 'OPERATOR',
      password: 'secreta',
    });
    expect(res.body).toMatchObject({ active: true, hourly_cost: null });
    const withCost = await call('admin', 'PUT', `/users/${res.body.id}/cost`, { hourly_cost: 180 });
    expect(withCost.body.hourly_cost).toBe(180);
    const dup = await call('admin', 'POST', '/users', {
      name: 'Otro',
      email: 'E2E-user@timetracker.test',
      role: 'OPERATOR',
      password: 'secreta',
    });
    expect(dup.status).toBe(409);
    expect((await call('contador1', 'GET', '/users')).status).toBe(403);
  });

  it('tarifas: no se traslapan', async () => {
    const own = (
      await call('admin', 'POST', '/catalog/clients', { ...client, name: 'E2E Tarifas' })
    ).body;
    const first = await call('admin', 'POST', '/rates', {
      client_id: own.id,
      hourly_rate: 200,
      valid_from: '2030-01-01',
      valid_to: '2030-06-30',
    });
    expect(first.status).toBe(201);
    const overlap = await call('admin', 'POST', '/rates', {
      client_id: own.id,
      hourly_rate: 220,
      valid_from: '2030-06-01',
    });
    expect(overlap.status).toBe(409);
    expect((await call('admin', 'DELETE', `/rates/${first.body.id}`)).status).toBe(200);
  });

  it('tarifas: una nueva cierra la vigente sin fin el día anterior', async () => {
    const own = (
      await call('admin', 'POST', '/catalog/clients', { ...client, name: 'E2E Tarifa vigente' })
    ).body;
    const current = await call('admin', 'POST', '/rates', {
      client_id: own.id,
      hourly_rate: 200,
      valid_from: '2031-01-01',
    });
    const next = await call('admin', 'POST', '/rates', {
      client_id: own.id,
      hourly_rate: 260,
      valid_from: '2032-01-01',
    });
    expect(next.status).toBe(201);
    const rates = (await call('admin', 'GET', '/rates')).body as unknown as {
      id: string;
      valid_to: string | null;
    }[];
    expect(rates.find((r) => r.id === current.body.id)?.valid_to).toBe('2031-12-31');
    for (const id of [next.body.id, current.body.id]) {
      expect((await call('admin', 'DELETE', `/rates/${id}`)).status).toBe(200);
    }
  });

  it('ajustes: valores por omisión, validación y guardado', async () => {
    const defaults = {
      idle_threshold_minutes: 5,
      workday_hours: 8,
      capture_schedule: { days: [1, 2, 3, 4, 5], start: '08:00', end: '19:00' },
    };
    expect((await call('contador1', 'GET', '/settings')).body).toEqual(defaults);
    const bad = { ...defaults, idle_threshold_minutes: 2 };
    expect((await call('admin', 'PUT', '/settings', bad)).status).toBe(400);
    const ok = {
      idle_threshold_minutes: 7,
      workday_hours: 7.5,
      capture_schedule: { days: [1, 6], start: '09:30', end: '00:00' },
    };
    expect((await call('admin', 'PUT', '/settings', ok)).body).toEqual(ok);
    expect((await call('contador1', 'GET', '/settings')).body).toEqual(ok);
  });

  it.each([
    ['sin horario', undefined],
    ['sin días', { days: [], start: '08:00', end: '19:00' }],
    ['día que no existe', { days: [0], start: '08:00', end: '19:00' }],
    ['día repetido', { days: [1, 1], start: '08:00', end: '19:00' }],
    ['hora mal escrita', { days: [1], start: '8:00', end: '19:00' }],
    ['termina antes de empezar', { days: [1], start: '19:00', end: '08:00' }],
  ])('rechaza un horario de captura %s', async (_, capture_schedule) => {
    const body = { idle_threshold_minutes: 5, workday_hours: 8, capture_schedule };
    expect((await call('admin', 'PUT', '/settings', body)).status).toBe(400);
  });
});
