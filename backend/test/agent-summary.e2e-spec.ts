// Requiere la base migrada y con el seed (pnpm prisma migrate deploy && pnpm prisma db seed).
// Usa a contador2 en un día sin otros datos de prueba.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma.service';

const BS = '00000000-0000-4000-8000-000000000001';
const DAY = '2026-10-15'; // 06:00 UTC a 06:00 UTC del 16

describe('resumen del día del agente (GET /agent/summary)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  let token: string;
  const events: string[] = [];
  const blocks: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0);
    base = await app.getUrl();
    prisma = app.get(PrismaService);
    const res = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'contador2@timetracker.test', password: 'demo123' }),
    });
    token = ((await res.json()) as { access_token: string }).access_token;
  });

  afterAll(async () => {
    await prisma.event.deleteMany({ where: { id: { in: events } } });
    await prisma.block.deleteMany({ where: { id: { in: blocks } } });
    await app.close();
  });

  const call = (path: string, method = 'GET', body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  const window = (from: string, to: string, title: string) => {
    const id = randomUUID();
    events.push(id);
    return {
      event_id: id,
      kind: 'window',
      started_at: from,
      ended_at: to,
      window: { process_name: 'EXCEL.EXE', window_title: title },
    };
  };

  it('suma lo del día (sin lo descartado) y cuenta los grupos sin cliente', async () => {
    const discarded = randomUUID();
    events.push(discarded);
    const batch = {
      batch_id: randomUUID(),
      events: [
        // 30 min clasificados (BS por alias).
        window('2026-10-15T15:00:00Z', '2026-10-15T15:30:00Z', 'Prenomina_BS.xlsx - Excel'),
        // 10 + 5 min sin cliente ni proceso: un solo grupo "Sin clasificar".
        window('2026-10-15T15:30:00Z', '2026-10-15T15:40:00Z', 'Libro1 - Excel'),
        window('2026-10-15T15:40:00Z', '2026-10-15T15:45:00Z', 'Libro2 - Excel'),
        // 20 min inactivos descartados: no cuentan.
        {
          event_id: discarded,
          kind: 'idle',
          started_at: '2026-10-15T15:45:00Z',
          ended_at: '2026-10-15T16:05:00Z',
          idle_resolution: 'discard',
        },
        // Del día anterior en México (05:00 UTC): no cuenta.
        window('2026-10-15T05:00:00Z', '2026-10-15T05:30:00Z', 'Libro3 - Excel'),
      ],
    };
    expect((await call('/ingest/events', 'POST', batch)).status).toBe(200);

    const process = await prisma.process.findUniqueOrThrow({ where: { code: 4 } });
    const manual = await call('/blocks', 'POST', {
      client_id: BS,
      process_id: process.id,
      date: DAY,
      duration_seconds: 600,
    });
    blocks.push(((await manual.json()) as { id: string }).id);

    const res = await call(`/agent/summary?date=${DAY}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      date: DAY,
      total_seconds: (30 + 10 + 5 + 10) * 60,
      unclassified_blocks: 1,
    });
  });

  it('una fecha mal escrita responde 400', async () => {
    expect((await call('/agent/summary?date=15-10-2026')).status).toBe(400);
  });
});
