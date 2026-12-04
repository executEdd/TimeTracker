// Requiere la base migrada y con el seed (pnpm prisma migrate deploy && pnpm prisma db seed).
// Usa a contador2 en un día sin otros datos de prueba.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma.service';

const DAY = '2026-09-10'; // 06:00 UTC a 06:00 UTC del 11

describe('consolidación al recibir eventos', () => {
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
        startedAt: { gte: new Date(`${DAY}T06:00:00Z`), lt: new Date('2026-09-11T06:00:00Z') },
      },
    });
    await prisma.block.deleteMany({ where: { userId, date } });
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

  const excel = (from: string, to: string, title: string) => ({
    event_id: randomUUID(),
    kind: 'window',
    started_at: `${DAY}T${from}:00Z`,
    ended_at: `${DAY}T${to}:00Z`,
    window: { process_name: 'EXCEL.EXE', window_title: title },
  });

  const blocks = () =>
    prisma.block.findMany({
      where: { userId, date },
      include: { client: true, process: true },
      orderBy: { measuredSeconds: 'desc' },
    });

  it('caso A: 30 + 35 min de Nómina de BS y 20 min de Facturación de Planeta → 1:05 y 0:20', async () => {
    const res = await send([
      excel('15:00', '15:30', 'Prenomina_BS.xlsx - Excel'),
      excel('15:30', '15:50', 'Factura PLANETA.xlsx - Excel'),
      excel('15:50', '16:25', 'Nomina quincenal BS.xlsx - Excel'),
    ]);
    expect(res.status).toBe(200);
    const result = await blocks();
    expect(result.map((b) => [b.client?.name, b.process?.code, b.measuredSeconds / 60])).toEqual([
      ['BS Ecológico', 3, 65],
      ['Planeta', 4, 20],
    ]);
    expect(result.every((b) => b.origin === 'AUTO' && b.status === 'PENDING')).toBe(true);
  });

  it('un evento tardío no toca el bloque confirmado: abre uno pendiente nuevo', async () => {
    await send([excel('15:00', '15:30', 'Prenomina_BS.xlsx - Excel')]);
    const [first] = await blocks();
    await prisma.block.update({
      where: { id: first.id },
      data: { status: 'CONFIRMED', confirmedAt: new Date() },
    });

    await send([excel('17:00', '17:10', 'Prenomina_BS.xlsx - Excel')]);
    const result = await blocks();
    expect(result.map((b) => [b.status, b.measuredSeconds / 60])).toEqual([
      ['CONFIRMED', 30],
      ['PENDING', 10],
    ]);
  });

  it('un reproceso y una nota del contador sobreviven al siguiente lote del agente', async () => {
    await send([excel('15:00', '15:30', 'Prenomina_BS.xlsx - Excel')]);
    const [first] = await blocks();
    const patch = await fetch(`${base}/blocks/${first.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({
        is_rework: true,
        rework_cause: 'CLIENT',
        notes: 'Incidencias tardías',
      }),
    });
    expect(patch.status).toBe(200);

    // El agente sigue trabajando: llega otro lote del mismo día.
    await send([excel('17:00', '17:10', 'Factura PLANETA.xlsx - Excel')]);
    const kept = await prisma.block.findUnique({ where: { id: first.id } });
    expect(kept).toMatchObject({
      origin: 'AUTO',
      status: 'PENDING',
      isRework: true,
      reworkCause: 'CLIENT',
      notes: 'Incidencias tardías',
      measuredSeconds: 30 * 60,
    });
    expect((await blocks()).map((b) => b.client?.name).sort()).toEqual(['BS Ecológico', 'Planeta']);
  });

  it('reenviar el mismo lote no cambia los bloques', async () => {
    const events = [excel('15:00', '15:30', 'Prenomina_BS.xlsx - Excel')];
    await send(events);
    const before = await blocks();
    await send(events);
    const after = await blocks();
    expect(after.map((b) => b.id)).toEqual(before.map((b) => b.id));
  });

  it('un lote nuevo suma al bloque existente sin cambiarle el id', async () => {
    await send([excel('15:00', '15:30', 'Prenomina_BS.xlsx - Excel')]);
    const [first] = await blocks();

    await send([excel('16:00', '16:20', 'Nomina quincenal BS.xlsx - Excel')]);
    const result = await blocks();
    expect(result.map((b) => [b.id, b.measuredSeconds / 60])).toEqual([[first.id, 50]]);
    const events = await prisma.event.count({ where: { blockId: first.id } });
    expect(events).toBe(2);
  });
});
