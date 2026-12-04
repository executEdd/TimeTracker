// Requiere la base migrada y con el seed (pnpm prisma migrate deploy && pnpm prisma db seed).
// Usa a contador2 en un día sin otros datos de prueba.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma.service';

const DAY = '2026-09-14'; // 06:00 UTC a 06:00 UTC del 15

describe('línea de la jornada por hora (GET /blocks/timeline)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  let token: string;
  let userId: string;
  const date = new Date(`${DAY}T00:00:00Z`);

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
    const body = (await res.json()) as { access_token: string; user: { id: string } };
    token = body.access_token;
    userId = body.user.id;
  });

  const cleanup = async () => {
    await prisma.event.deleteMany({
      where: {
        userId,
        startedAt: { gte: new Date(`${DAY}T06:00:00Z`), lt: new Date('2026-09-15T06:00:00Z') },
      },
    });
    await prisma.block.deleteMany({ where: { userId, date } });
  };
  beforeEach(cleanup);
  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const headers = () => ({ authorization: `Bearer ${token}` });

  const send = (events: unknown[]) =>
    fetch(`${base}/ingest/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers() },
      body: JSON.stringify({ batch_id: randomUUID(), events }),
    });

  const excel = (from: string, to: string, title: string) => ({
    event_id: randomUUID(),
    kind: 'window',
    started_at: `${DAY}T${from}Z`,
    ended_at: `${DAY}T${to}Z`,
    window: { process_name: 'EXCEL.EXE', window_title: title },
  });

  const timeline = async (day = DAY) => {
    const res = await fetch(`${base}/blocks/timeline?date=${day}`, { headers: headers() });
    return { status: res.status, body: (await res.json()) as Record<string, string>[] };
  };

  it('junta los eventos seguidos del mismo bloque y respeta el orden del día', async () => {
    const nomina = 'Prenomina_BS.xlsx - Excel';
    const factura = 'Factura PLANETA.xlsx - Excel';
    expect(
      (
        await send([
          excel('15:00:00', '15:30:00', nomina),
          excel('15:30:00', '15:50:00', nomina),
          excel('15:50:00', '16:10:00', factura),
          excel('16:10:00', '16:25:00', nomina),
          // 30 s después: sigue siendo el mismo tramo.
          excel('16:25:30', '16:40:00', nomina),
        ])
      ).status,
    ).toBe(200);

    const blocks = await prisma.block.findMany({
      where: { userId, date },
      include: { client: true },
    });
    const idOf = (name: string) => blocks.find((b) => b.client?.name === name)?.id;

    const { status, body } = await timeline();
    expect(status).toBe(200);
    expect(body).toEqual([
      {
        block_id: idOf('BS Ecológico'),
        started_at: `${DAY}T15:00:00Z`,
        ended_at: `${DAY}T15:50:00Z`,
      },
      { block_id: idOf('Planeta'), started_at: `${DAY}T15:50:00Z`, ended_at: `${DAY}T16:10:00Z` },
      {
        block_id: idOf('BS Ecológico'),
        started_at: `${DAY}T16:10:00Z`,
        ended_at: `${DAY}T16:40:00Z`,
      },
    ]);
  });

  it('no incluye los bloques descartados', async () => {
    await send([excel('15:00:00', '15:30:00', 'Factura PLANETA.xlsx - Excel')]);
    await prisma.block.updateMany({ where: { userId, date }, data: { status: 'DISCARDED' } });
    expect((await timeline()).body).toEqual([]);
  });

  it('rechaza una fecha inválida', async () => {
    expect((await timeline('14-09-2026')).status).toBe(400);
  });
});
