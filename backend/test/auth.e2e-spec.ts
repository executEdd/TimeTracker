// Requiere la base migrada y con el seed (pnpm prisma migrate deploy && pnpm prisma db seed).
import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';

describe('login y roles', () => {
  let app: INestApplication;
  let base: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0);
    base = await app.getUrl();
  });

  afterAll(() => app.close());

  const login = async (email: string, password = 'demo123') =>
    fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

  const tokenOf = async (email: string) =>
    ((await (await login(email)).json()) as { access_token: string }).access_token;

  const getUsers = (token?: string) =>
    fetch(`${base}/users`, { headers: token ? { authorization: `Bearer ${token}` } : {} });

  it('rechaza una contraseña incorrecta', async () => {
    expect((await login('contador1@timetracker.test', 'mala')).status).toBe(401);
  });

  it('GET /me devuelve al usuario del token', async () => {
    const res = await fetch(`${base}/me`, {
      headers: { authorization: `Bearer ${await tokenOf('contador1@timetracker.test')}` },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      email: 'contador1@timetracker.test',
      role: 'OPERATOR',
    });
  });

  it('cada quien cambia solo su foto de perfil, y los demás la ven', async () => {
    const avatar = async (email: string, method = 'GET', image?: string) => {
      const res = await fetch(`${base}/me/avatar`, {
        method,
        headers: {
          authorization: `Bearer ${await tokenOf(email)}`,
          'content-type': 'application/json',
        },
        ...(image === undefined ? {} : { body: JSON.stringify({ image }) }),
      });
      return { status: res.status, image: ((await res.json()) as { image?: unknown }).image };
    };
    const [me, other] = ['contador1@timetracker.test', 'contador2@timetracker.test'];
    const image = 'data:image/webp;base64,UklGRg==';
    expect(await avatar(me, 'PUT', image)).toEqual({ status: 200, image });
    expect((await avatar(me)).image).toBe(image);
    expect((await avatar(other)).image).toBeNull();
    const all = await fetch(`${base}/avatars`, {
      headers: { authorization: `Bearer ${await tokenOf(other)}` },
    });
    expect(await all.json()).toContainEqual({ user_id: expect.any(String), image });
    for (const bad of ['https://otro.sitio/x.png', 'data:image/svg+xml;base64,PHN2Zz4=']) {
      expect((await avatar(me, 'PUT', bad)).status).toBe(400);
    }
    expect((await avatar(me, 'DELETE')).image).toBeNull();
    expect((await avatar(me)).image).toBeNull();
  });

  it('contador1 recibe 403 en GET /users', async () => {
    expect((await getUsers(await tokenOf('contador1@timetracker.test'))).status).toBe(403);
  });

  it('admin puede ver GET /users', async () => {
    expect((await getUsers(await tokenOf('admin@timetracker.test'))).status).toBe(200);
  });

  it('sin token responde 401', async () => {
    expect((await getUsers()).status).toBe(401);
  });
});
