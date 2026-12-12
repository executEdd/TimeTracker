// Límite de intentos en los dos logins y encabezados de seguridad. Requiere la base migrada y con el seed.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('límite de intentos de login y encabezados', () => {
  let app: INestApplication;
  let base: string;

  beforeEach(async () => {
    // Como en el hospedaje: el proxy dice la IP real en X-Forwarded-For.
    process.env.TRUST_PROXY = '1';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.listen(0);
    base = await app.getUrl();
  });

  afterEach(async () => {
    delete process.env.TRUST_PROXY;
    await app.close();
  });

  const login = (email: unknown, password = 'mala', ip = '203.0.113.1', path = '/auth/login') =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify({
        email,
        password,
        agent_id: randomUUID(),
        machine: 'LAPTOP',
        windows_user: 'ana',
      }),
    });

  it('al undécimo intento responde 429, aunque la contraseña sea la buena', async () => {
    // La web y el agente cuentan juntos, y las mayúsculas del correo no dan intentos extra.
    for (let i = 0; i < 5; i++) {
      expect((await login('contador1@timetracker.test')).status).toBe(401);
      const agent = await login(
        'Contador1@timetracker.test',
        'mala',
        undefined,
        '/auth/agent/login',
      );
      expect(agent.status).toBe(401);
    }
    const blocked = await login('contador1@timetracker.test', 'demo123');
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({
      message: 'Demasiados intentos. Espera 15 minutos y vuelve a intentarlo.',
    });

    // Los compañeros de la misma oficina y la misma cuenta desde otra red siguen entrando.
    expect((await login('contador2@timetracker.test', 'demo123')).status).toBe(200);
    expect((await login('contador1@timetracker.test', 'demo123', '198.51.100.7')).status).toBe(200);
  });

  it('una IP no puede probar contraseñas con muchos correos', async () => {
    for (let i = 0; i < 100; i++) {
      expect((await login(`nadie${i}@timetracker.test`)).status).toBe(401);
    }
    expect((await login('contador2@timetracker.test', 'demo123')).status).toBe(429);
  });

  it('un correo que no es texto no rompe el límite', async () => {
    expect((await login({ raro: true })).status).toBe(400);
  });

  it('manda los encabezados de seguridad y no dice qué servidor es', async () => {
    const { headers } = await fetch(`${base}/settings`);
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(headers.get('strict-transport-security')).toContain('max-age=');
    expect(headers.get('x-powered-by')).toBeNull();
  });
});
