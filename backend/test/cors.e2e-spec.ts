// CORS: la ventana del agente puede llamar a la API; un sitio cualquiera, no.
import 'dotenv/config';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { allowedOrigins, configureApp } from '../src/app.setup';

describe('CORS', () => {
  let app: INestApplication;
  let base: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.listen(0);
    base = await app.getUrl();
  });

  afterAll(() => app.close());

  const preflight = async (origin: string) => {
    const res = await fetch(`${base}/blocks`, {
      method: 'OPTIONS',
      headers: {
        origin,
        'access-control-request-method': 'PATCH',
        'access-control-request-headers': 'authorization,content-type',
      },
    });
    return res.headers;
  };

  it('deja entrar a la ventana del agente con su token', async () => {
    const headers = await preflight('http://tauri.localhost');
    expect(headers.get('access-control-allow-origin')).toBe('http://tauri.localhost');
    expect(headers.get('access-control-allow-methods')).toContain('PATCH');
    expect(headers.get('access-control-allow-headers')).toContain('authorization');
  });

  it('un origen desconocido no recibe permiso', async () => {
    expect(
      (await preflight('https://otro-sitio.com')).get('access-control-allow-origin'),
    ).toBeNull();
  });

  it('CORS_ORIGINS agrega orígenes, sin espacios ni diagonal final', () => {
    expect(allowedOrigins('')).toEqual(['http://tauri.localhost']);
    expect(allowedOrigins('https://tt.despacho.mx/, http://localhost:1420,')).toEqual([
      'http://tauri.localhost',
      'https://tt.despacho.mx',
      'http://localhost:1420',
    ]);
  });
});
