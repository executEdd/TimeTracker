// Laptop sin conexión: los eventos llegan tarde, repetidos, a la vez o en lotes grandes, y los
// bloques deben sumar exactamente lo trabajado. Requiere la base migrada y con el seed.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/common/prisma.service';

// Días de contador2 que no usa ninguna otra suite.
const DAYS = ['2026-08-10', '2026-08-11', '2026-08-12'];
const FROM = new Date('2026-08-10T06:00:00Z');
const TO = new Date('2026-08-13T06:00:00Z');

describe('eventos acumulados sin conexión', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  let token: string;
  let userId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.listen(0);
    base = await app.getUrl();
    prisma = app.get(PrismaService);
    const res = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'contador2@timetracker.test', password: 'demo123' }),
    });
    const body = (await res.json()) as { access_token: string; user: { id: string } };
    token = body.access_token;
    userId = body.user.id;
  });

  const cleanup = async () => {
    await prisma.event.deleteMany({ where: { userId, startedAt: { gte: FROM, lt: TO } } });
    await prisma.block.deleteMany({
      where: { userId, date: { in: DAYS.map((d) => new Date(`${d}T00:00:00Z`)) } },
    });
  };
  beforeEach(cleanup);
  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const send = (events: unknown[]) =>
    fetch(`${base}/ingest/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ batch_id: randomUUID(), events }),
    });

  /** El tramo de 1 min número `n` del día, desde las 9:00 de México. */
  const minute = (day: string, n: number, url?: string) => {
    const start = new Date(`${day}T15:00:00Z`).getTime() + n * 60_000;
    return {
      event_id: randomUUID(),
      kind: 'window' as const,
      started_at: new Date(start).toISOString(),
      ended_at: new Date(start + 60_000).toISOString(),
      window: {
        process_name: 'EXCEL.EXE',
        window_title: `Prenomina_BS ${n}.xlsx - Excel`,
        ...(url ? { url } : {}),
      },
    };
  };

  /** Segundos que suman los bloques de cada día. */
  const totals = async () => {
    const blocks = await prisma.block.findMany({
      where: { userId, date: { in: DAYS.map((d) => new Date(`${d}T00:00:00Z`)) } },
    });
    return DAYS.map((d) =>
      blocks
        .filter((b) => b.date.toISOString().startsWith(d))
        .reduce((sum, b) => sum + b.measuredSeconds, 0),
    );
  };

  it('tres días acumulados llegan completos aunque se repitan lotes', async () => {
    const queue = DAYS.flatMap((day) => Array.from({ length: 80 }, (_, n) => minute(day, n)));
    for (let i = 0; i < queue.length; i += 100) {
      const lot = queue.slice(i, i + 100);
      expect((await send(lot)).status).toBe(200);
      // La respuesta se perdió en la red: el agente reenvía el mismo lote.
      expect(await (await send(lot)).json()).toEqual({ accepted: 0, duplicates: lot.length });
    }
    expect(await totals()).toEqual([4800, 4800, 4800]);
  });

  it('lotes que se procesan a la vez no cuentan dos veces el mismo tiempo', async () => {
    const lots = Array.from({ length: 6 }, (_, n) => [minute(DAYS[0], n)]);
    const statuses = await Promise.all(lots.map(async (lot) => (await send(lot)).status));
    expect(statuses).toEqual(lots.map(() => 200));
    expect((await totals())[0]).toBe(6 * 60);
  });

  it('si el backend se cayó después de guardar, el reenvío arma los bloques', async () => {
    const event = minute(DAYS[0], 0);
    // Lo que queda en la base si el proceso muere entre guardar y consolidar.
    await prisma.event.create({
      data: {
        id: event.event_id,
        userId,
        kind: 'window',
        startedAt: event.started_at,
        endedAt: event.ended_at,
        processName: event.window.process_name,
        windowTitle: event.window.window_title,
      },
    });
    expect(await (await send([event])).json()).toEqual({ accepted: 0, duplicates: 1 });
    expect((await totals())[0]).toBe(60);
  });

  it('acepta un lote de 100 eventos con direcciones largas', async () => {
    const url = `https://portal.sat.gob.mx/?q=${'x'.repeat(4000)}`;
    const lot = Array.from({ length: 100 }, (_, n) => minute(DAYS[0], n, url));
    expect((await send(lot)).status).toBe(200);
  });
});
