// Conciliación (B6). Requiere la base migrada y con el seed. Usa a contador2 en un día propio.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma.service';

const DAY = '2026-08-20';
const BS = '00000000-0000-4000-8000-000000000001';
const PLANETA = '00000000-0000-4000-8000-000000000002';

type Block = {
  id: string;
  user_id: string;
  client_id: string | null;
  measured_seconds: number;
  adjusted_seconds: number | null;
  origin: string;
  status: string;
};

describe('conciliación de bloques (B6)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  const token: Record<string, string> = {};
  const userId: Record<string, string> = {};
  let nomina: string;
  let facturacion: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0);
    base = await app.getUrl();
    prisma = app.get(PrismaService);
    for (const who of ['contador1', 'contador2', 'admin']) {
      const res = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: `${who}@timetracker.test`, password: 'demo123' }),
      });
      const body = (await res.json()) as { access_token: string; user: { id: string } };
      token[who] = body.access_token;
      userId[who] = body.user.id;
    }
    nomina = (await prisma.process.findUniqueOrThrow({ where: { code: 3 } })).id;
    facturacion = (await prisma.process.findUniqueOrThrow({ where: { code: 4 } })).id;
  });

  const cleanup = async () => {
    const date = new Date(`${DAY}T00:00:00Z`);
    await prisma.event.deleteMany({
      where: {
        userId: userId.contador2,
        startedAt: { gte: new Date(`${DAY}T06:00:00Z`), lt: new Date('2026-08-21T06:00:00Z') },
      },
    });
    await prisma.block.deleteMany({ where: { date } });
  };
  beforeEach(cleanup);
  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token[who]}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as unknown };
  };

  const manual = async (seconds: number, client = BS, process = nomina, who = 'contador2') =>
    (
      await call(who, 'POST', '/blocks', {
        client_id: client,
        process_id: process,
        date: DAY,
        seconds,
      })
    ).body as Block;

  it('GET /blocks: cada contador ve lo suyo; el admin ve todo', async () => {
    await manual(600);
    await manual(900, BS, nomina, 'contador1');
    const mine = (await call('contador2', 'GET', `/blocks?date=${DAY}`)).body as Block[];
    expect(mine.map((b) => b.user_id)).toEqual([userId.contador2]);
    const all = (await call('admin', 'GET', `/blocks?date=${DAY}`)).body as Block[];
    expect(all).toHaveLength(2);
  });

  it('un contador no puede tocar el bloque de otro', async () => {
    const other = await manual(900, BS, nomina, 'contador1');
    const res = await call('contador2', 'POST', `/blocks/${other.id}/discard`);
    expect(res.status).toBe(403);
  });

  it('el admin ve el día de un contador pero no lo modifica ni lo confirma', async () => {
    const other = await manual(900, BS, nomina, 'contador2');
    const seen = await call('admin', 'GET', `/blocks?date=${DAY}&user_id=${userId.contador2}`);
    expect((seen.body as Block[]).map((b) => b.id)).toEqual([other.id]);

    expect(
      (await call('admin', 'PATCH', `/blocks/${other.id}`, { client_id: PLANETA })).status,
    ).toBe(403);
    expect((await call('admin', 'POST', '/blocks/confirm', { ids: [other.id] })).status).toBe(403);
    expect((await call('admin', 'POST', `/blocks/${other.id}/discard`)).status).toBe(403);
    const kept = await prisma.block.findUniqueOrThrow({ where: { id: other.id } });
    expect(kept).toMatchObject({ clientId: BS, status: 'PENDING' });
  });

  it('GET /blocks/users: solo id y nombre, y no para los contadores', async () => {
    expect((await call('contador2', 'GET', '/blocks/users')).status).toBe(403);
    const res = await call('admin', 'GET', '/blocks/users');
    expect(res.status).toBe(200);
    const users = res.body as Record<string, unknown>[];
    expect(users.map((u) => u.id)).toContain(userId.contador2);
    expect(users.every((u) => Object.keys(u).sort().join() === 'id,name')).toBe(true);
  });

  it('cambiar el tiempo exige motivo y pasa el bloque automático a ADJUSTED', async () => {
    await call('contador2', 'POST', '/ingest/events', {
      batch_id: randomUUID(),
      events: [
        {
          event_id: randomUUID(),
          kind: 'window',
          started_at: `${DAY}T15:00:00Z`,
          ended_at: `${DAY}T15:30:00Z`,
          window: { process_name: 'EXCEL.EXE', window_title: 'Prenomina_BS.xlsx - Excel' },
        },
      ],
    });
    const [auto] = (await call('contador2', 'GET', `/blocks?date=${DAY}`)).body as Block[];
    expect(auto.origin).toBe('AUTO');

    expect(
      (await call('contador2', 'PATCH', `/blocks/${auto.id}`, { adjusted_seconds: 1500 })).status,
    ).toBe(400);
    const res = await call('contador2', 'PATCH', `/blocks/${auto.id}`, {
      adjusted_seconds: 1500,
      adjust_reason: 'Una pausa no detectada',
      is_rework: true,
      rework_cause: 'CLIENT',
    });
    expect(res.body).toMatchObject({
      origin: 'ADJUSTED',
      measured_seconds: 1800,
      adjusted_seconds: 1500,
      is_rework: true,
      rework_cause: 'CLIENT',
    });
    const events = (await call('contador2', 'GET', `/blocks/${auto.id}/events`)).body as unknown[];
    expect(events).toHaveLength(1);
  });

  it('unir suma los tiempos', async () => {
    const a = await manual(600);
    const b = await manual(900, PLANETA, facturacion);
    const res = await call('contador2', 'POST', '/blocks/merge', { ids: [a.id, b.id] });
    expect(res.body).toMatchObject({ id: a.id, client_id: BS, measured_seconds: 1500 });
    const left = (await call('contador2', 'GET', `/blocks?date=${DAY}`)).body as Block[];
    expect(left).toHaveLength(1);
  });

  it('dividir conserva el total', async () => {
    const a = await manual(3600);
    const res = await call('contador2', 'POST', `/blocks/${a.id}/split`, {
      seconds: 1200,
      client_id: PLANETA,
      process_id: facturacion,
    });
    const [original, part] = res.body as Block[];
    expect(original.adjusted_seconds).toBe(2400);
    expect(part).toMatchObject({ client_id: PLANETA, adjusted_seconds: 1200 });
  });

  it('confirmar el día deja los bloques sin cambios posibles', async () => {
    const a = await manual(600);
    const confirmed = (await call('contador2', 'POST', '/blocks/confirm', { date: DAY }))
      .body as Block[];
    expect(confirmed.map((b) => b.status)).toEqual(['CONFIRMED']);
    expect((await call('contador2', 'POST', `/blocks/${a.id}/discard`)).status).toBe(409);
  });

  it('descartar marca el bloque como DISCARDED', async () => {
    const a = await manual(600);
    expect((await call('contador2', 'POST', `/blocks/${a.id}/discard`)).body).toMatchObject({
      status: 'DISCARDED',
    });
  });
});
