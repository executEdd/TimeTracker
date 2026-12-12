// Cliente de la API. Los tipos salen de shared/api.openapi.yaml: después de cambiarlo, corre `pnpm gen:api`.
import createClient, { type Middleware } from 'openapi-fetch';
import { clearSession, getSession } from '../auth/session';
import { desktopConfig, isDesktop, rejectToken } from '../desktop/bridge';
import { mockMiddleware } from './mock';
import { mockAdminMiddleware } from './mock-admin';
import { mockAiMiddleware } from './mock-ai';
import { mockCatalogMiddleware } from './mock-catalog';
import { mockReportsMiddleware } from './mock-reports';
import type { paths } from './schema';

export type { components, paths } from './schema';

// Dentro del agente, la dirección es la de su `config.json`.
export const API_BASE_URL: string =
  desktopConfig()?.apiBaseUrl ?? import.meta.env.VITE_API_URL ?? '/api';

// Todas las rutas que usa la web están en el contrato: los tipos de `api` salen solo de él.
export const api = createClient<paths>({ baseUrl: API_BASE_URL });

// Con un 401 en estas rutas la sesión actual sigue sirviendo: en el login es una contraseña
// incorrecta y en el canje de "Ver mi día", un enlace vencido.
const NOT_A_SESSION_401 = new Set(['/auth/login', '/auth/web-code/exchange']);

// Agrega el token a cada llamada. Con un 401 la sesión ya no sirve (por ejemplo, se cerró la
// sesión en el agente de la bandeja): se borra y se va al login. Dentro del agente, él la cierra.
export const authMiddleware: Middleware = {
  onRequest({ request }) {
    const session = getSession();
    if (session) request.headers.set('Authorization', `Bearer ${session.token}`);
    return request;
  },
  async onResponse({ request, response, schemaPath }) {
    if (response.status === 401 && !NOT_A_SESSION_401.has(schemaPath)) {
      clearSession();
      if (isDesktop()) {
        await rejectToken(request.headers.get('Authorization')?.replace('Bearer ', '') ?? '');
        return;
      }
      window.location.assign('/login');
    }
  },
};

api.use(authMiddleware);

// En la simulación, cada llamada tarda como una real, para que se vea a Aura mientras carga.
const MOCK_LATENCY_MS = 400;
const mockLatencyMiddleware: Middleware = {
  async onRequest({ request }) {
    await new Promise((resolve) => setTimeout(resolve, MOCK_LATENCY_MS));
    return request;
  },
};

// Con VITE_MOCK=1 la API se simula con datos de ejemplo (src/api/mock.ts) y nada sale a la red.
if (import.meta.env.VITE_MOCK === '1') {
  api.use(
    mockLatencyMiddleware,
    mockAdminMiddleware,
    mockAiMiddleware,
    mockCatalogMiddleware,
    mockReportsMiddleware,
    mockMiddleware,
  );
}
