// Requiere la base migrada y con el seed (pnpm prisma migrate deploy && pnpm prisma db seed).
import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';

describe('catálogo de solo lectura', () => {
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

  const get = (path: string, auth: string | null = token) =>
    fetch(`${base}${path}`, { headers: auth ? { authorization: `Bearer ${auth}` } : {} });

  it('GET /catalog/clients trae las carpetas de BS Ecológico', async () => {
    const res = await get('/catalog/clients');
    expect(res.status).toBe(200);
    const clients = (await res.json()) as { name: string; folder_paths: string[] }[];
    expect(clients.find((c) => c.name === 'BS Ecológico')?.folder_paths).toEqual([
      'Z:\\Clientes\\BS_ECOLOGICO',
    ]);
  });

  it('GET /catalog/processes trae las 14 actividades en orden', async () => {
    const res = await get('/catalog/processes');
    expect(res.status).toBe(200);
    const processes = (await res.json()) as { code: number; name: string }[];
    // Otra suite crea los suyos ("E2E …") a la vez.
    const codes = processes.filter((p) => !p.name.startsWith('E2E ')).map((p) => p.code);
    expect(codes).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
  });

  it('sin token responde 401', async () => {
    expect((await get('/catalog/clients', null)).status).toBe(401);
  });
});
