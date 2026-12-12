// Configuración HTTP de la app, la misma en producción (main.ts) y en las pruebas e2e.
import { type INestApplication, ValidationPipe } from '@nestjs/common';

/** Origen de la ventana "Dashboard" del agente (Tauri en Windows). */
const AGENT_ORIGIN = 'http://tauri.localhost';

/** Orígenes permitidos: el agente y los de CORS_ORIGINS (separados por comas). */
export function allowedOrigins(env = process.env.CORS_ORIGINS): string[] {
  const extra = (env ?? '').split(',').map((origin) => origin.trim().replace(/\/+$/, ''));
  return [AGENT_ORIGIN, ...extra.filter(Boolean)];
}

export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  // La sesión va en el encabezado Authorization, sin cookies: no hace falta `credentials`.
  app.enableCors({ origin: allowedOrigins() });
}
