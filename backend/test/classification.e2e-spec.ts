// Requiere la base migrada y con el seed (pnpm prisma migrate deploy && pnpm prisma db seed).
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma.service';

describe('clasificación', () => {
  let app: INestApplication;
  let base: string;
  let token: string;
  const created: string[] = [];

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

  afterAll(async () => {
    await app.get(PrismaService).event.deleteMany({ where: { id: { in: created } } });
    await app.close();
  });

  const post = (path: string, body: unknown) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });

  it('POST /classification/preview: el Excel de BS es BS Ecológico · Nómina', async () => {
    const res = await post('/classification/preview', {
      window: { process_name: 'EXCEL.EXE', window_title: 'Prenomina_BS.xlsx - Excel' },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      client: { name: 'BS Ecológico' },
      process: { code: 3, name: 'NOMINA' },
      classified_by: 'ALIAS',
    });
  });

  it('POST /classification/preview sin pistas responde null', async () => {
    const res = await post('/classification/preview', {
      window: { process_name: 'notepad.exe', window_title: 'Sin título - Bloc de notas' },
    });
    expect(await res.json()).toEqual({ client: null, process: null, classified_by: 'NONE' });
  });

  it('POST /classification/preview sin ventana responde 400', async () => {
    expect((await post('/classification/preview', {})).status).toBe(400);
  });

  it('al recibir eventos los clasifica, y WhatsApp hereda el cliente de al lado', async () => {
    const excel = randomUUID();
    const whatsapp = randomUUID();
    created.push(excel, whatsapp);
    const res = await post('/ingest/events', {
      batch_id: randomUUID(),
      events: [
        {
          event_id: excel,
          kind: 'window',
          started_at: '2026-11-30T15:00:00Z',
          ended_at: '2026-11-30T15:30:00Z',
          window: {
            process_name: 'EXCEL.EXE',
            window_title: 'Balance.xlsx - Excel',
            file_path: 'Z:\\Clientes\\BS_ECOLOGICO\\Balance.xlsx',
          },
        },
        {
          event_id: whatsapp,
          kind: 'window',
          started_at: '2026-11-30T15:32:00Z',
          ended_at: '2026-11-30T15:35:00Z',
          window: { process_name: 'WhatsApp.exe', window_title: 'WhatsApp' },
        },
      ],
    });
    expect(res.status).toBe(200);

    const stored = await app.get(PrismaService).event.findMany({
      where: { id: { in: [excel, whatsapp] } },
      include: { client: true },
    });
    const byId = Object.fromEntries(stored.map((e) => [e.id, e]));
    expect(byId[excel]).toMatchObject({ classifiedBy: 'FOLDER', client: { name: 'BS Ecológico' } });
    expect(byId[whatsapp]).toMatchObject({
      classifiedBy: 'TEMPORAL',
      client: { name: 'BS Ecológico' },
    });
  });

  it('clasifica por su nota los eventos manuales y externos sin cliente', async () => {
    const prisma = app.get(PrismaService);
    const impuestos = await prisma.process.findUniqueOrThrow({ where: { code: 2 } });
    const reunion = randomUUID();
    const conProceso = randomUUID();
    const sinPistas = randomUUID();
    created.push(reunion, conProceso, sinPistas);
    const res = await post('/ingest/events', {
      batch_id: randomUUID(),
      events: [
        {
          event_id: reunion,
          kind: 'manual',
          started_at: '2026-11-29T15:00:00Z',
          ended_at: '2026-11-29T16:00:00Z',
          note: 'Reunión con BS',
        },
        {
          event_id: conProceso,
          kind: 'manual',
          started_at: '2026-11-29T16:00:00Z',
          ended_at: '2026-11-29T16:30:00Z',
          note: 'Revisión de BS en papel',
          process_id: impuestos.id,
        },
        {
          event_id: sinPistas,
          kind: 'external',
          external_type: 'meeting',
          started_at: '2026-11-29T17:00:00Z',
          ended_at: '2026-11-29T17:30:00Z',
          note: 'OBSERVACIONES',
        },
      ],
    });
    expect(res.status).toBe(200);

    const stored = await prisma.event.findMany({
      where: { id: { in: [reunion, conProceso, sinPistas] } },
      include: { client: true, process: true },
    });
    const byId = Object.fromEntries(stored.map((e) => [e.id, e]));
    expect(byId[reunion]).toMatchObject({
      classifiedBy: 'ALIAS',
      client: { name: 'BS Ecológico' },
      process: { code: 14 },
    });
    // El proceso que eligió el usuario se respeta; solo se completa el cliente.
    expect(byId[conProceso]).toMatchObject({
      classifiedBy: 'ALIAS',
      client: { name: 'BS Ecológico' },
      process: { code: 2 },
    });
    expect(byId[sinPistas]).toMatchObject({ classifiedBy: 'NONE', clientId: null });
  });
});
