// Configuración HTTP de la app, la misma en producción (main.ts) y en las pruebas e2e.
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';

/** Origen de la ventana "Dashboard" del agente (Tauri en Windows). */
const AGENT_ORIGIN = 'http://tauri.localhost';

/** Orígenes permitidos: el agente y los de CORS_ORIGINS (separados por comas). */
export function allowedOrigins(env = process.env.CORS_ORIGINS): string[] {
  const extra = (env ?? '').split(',').map((origin) => origin.trim().replace(/\/+$/, ''));
  return [AGENT_ORIGIN, ...extra.filter(Boolean)];
}

export function configureApp(nest: INestApplication): void {
  const app = nest as NestExpressApplication;
  // Detrás del proxy del hospedaje, la IP real (la que cuenta los intentos de login) llega en
  // X-Forwarded-For. Sin proxy debe quedar en 0: cualquiera podría inventarse ese encabezado.
  app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 0));
  app.use(helmet());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  // La sesión va en el encabezado Authorization, sin cookies: no hace falta `credentials`.
  app.enableCors({ origin: allowedOrigins() });
  // Un lote lleva hasta 100 eventos; con direcciones largas pasa de los 100 kB por omisión.
  app.useBodyParser('json', { limit: '2mb' });
}
