// Requiere la base migrada y con el seed (pnpm prisma migrate deploy && pnpm prisma db seed).
import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma.service';

const BS = '00000000-0000-4000-8000-000000000001';

describe('actividad manual (POST /blocks)', () => {
  let app: INestApplication;
  let base: string;
  let token: string;
  let processId: string;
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
    processId = (await app.get(PrismaService).process.findUniqueOrThrow({ where: { code: 3 } })).id;
  });

  afterAll(async () => {
    await app.get(PrismaService).block.deleteMany({ where: { id: { in: created } } });
    await app.close();
  });

  const post = (body: unknown) =>
    fetch(`${base}/blocks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });

  it('crea un bloque MANUAL pendiente con cliente y proceso', async () => {
    const res = await post({
      client_id: BS,
      process_id: processId,
      date: '2026-12-02',
      duration_seconds: 5400,
      notes: 'Revisión de pólizas en papel',
    });
    expect(res.status).toBe(201);
    const block = (await res.json()) as Record<string, unknown>;
    created.push(block.id as string);
    expect(block).toMatchObject({
      date: '2026-12-02',
      client_name: 'BS Ecológico',
      process_name: 'NOMINA',
      measured_seconds: 5400,
      origin: 'MANUAL',
      status: 'PENDING',
    });
  });

  it('rechaza una duración de 0 y un cliente que no existe', async () => {
    const ok = { client_id: BS, process_id: processId, date: '2026-12-02' };
    expect((await post({ ...ok, duration_seconds: 0 })).status).toBe(400);
    expect(
      (
        await post({
          ...ok,
          client_id: '00000000-0000-4000-8000-0000000000ff',
          duration_seconds: 600,
        })
      ).status,
    ).toBe(400);
  });
});
