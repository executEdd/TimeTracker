// Requiere la base migrada y con el seed (pnpm prisma migrate deploy && pnpm prisma db seed).
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';

describe('ingesta de eventos', () => {
  let app: INestApplication;
  let base: string;
  let token: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0);
    base = await app.getUrl();
    const res = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'contador1@timetracker.test', password: 'demo123' }),
    });
    token = ((await res.json()) as { access_token: string }).access_token;
  });

  afterAll(() => app.close());

  const send = (body: unknown, auth = token) =>
    fetch(`${base}/ingest/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${auth}` },
      body: JSON.stringify(body),
    });

  const batch = () => ({
    batch_id: randomUUID(),
    events: [
      {
        event_id: randomUUID(),
        kind: 'window',
        started_at: '2026-12-02T15:00:00Z',
        ended_at: '2026-12-02T15:30:00Z',
        window: {
          process_name: 'EXCEL.EXE',
          window_title: 'Prenomina_BS.xlsx - Excel',
          file_path: 'Z:\\Clientes\\BS_ECOLOGICO\\Prenomina_BS.xlsx',
        },
      },
      {
        event_id: randomUUID(),
        kind: 'idle',
        started_at: '2026-12-02T15:30:00Z',
        ended_at: '2026-12-02T15:40:00Z',
        idle_resolution: 'discard',
      },
    ],
  });

  it('el mismo lote dos veces: la segunda solo trae duplicados', async () => {
    const body = batch();
    const first = await send(body);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ accepted: 2, duplicates: 0 });

    const second = await send(body);
    expect(await second.json()).toEqual({ accepted: 0, duplicates: 2 });
  });

  it('rechaza un evento que no cumple el contrato', async () => {
    const body = batch();
    delete (body.events[1] as { idle_resolution?: string }).idle_resolution;
    expect((await send(body)).status).toBe(400);
  });

  it('sin token válido responde 401', async () => {
    expect((await send(batch(), 'no-es-un-token')).status).toBe(401);
  });
});
