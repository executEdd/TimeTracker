// Cliente de la API. Los tipos salen de shared/api.openapi.yaml: después de cambiarlo, corre `pnpm gen:api`.
import createClient, { type Middleware } from 'openapi-fetch';
import { clearSession, getSession } from '../auth/session';
import { mockMiddleware } from './mock';
import { mockAdminMiddleware } from './mock-admin';
import { mockCatalogMiddleware } from './mock-catalog';
import { mockReportsMiddleware } from './mock-reports';
import type { provisionalPaths } from './provisional';
import type { paths } from './schema';

export type { components, paths } from './schema';

export const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? '/api';

// `provisionalPaths`: rutas que aún no están en el contrato (ver provisional.ts). Si una ruta ya
// está en el contrato pero solo con parte de sus métodos (p. ej. /blocks solo con POST), manda la
// provisional: el contrato marca los métodos que no tiene como `never`, y al combinarlos se
// anulaban los que usa la web. Al pasar cada ruta completa al contrato, se quita de provisional.ts.
type ApiPaths = Omit<paths, keyof provisionalPaths> & provisionalPaths;

export const api = createClient<ApiPaths>({ baseUrl: API_BASE_URL });

// Agrega el token a cada llamada. Con un 401 la sesión ya no sirve: se borra y se va al login
// (salvo en el propio login, donde un 401 solo significa contraseña incorrecta).
export const authMiddleware: Middleware = {
  onRequest({ request }) {
    const session = getSession();
    if (session) request.headers.set('Authorization', `Bearer ${session.token}`);
    return request;
  },
  onResponse({ response, schemaPath }) {
    if (response.status === 401 && schemaPath !== '/auth/login') {
      clearSession();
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
    mockCatalogMiddleware,
    mockReportsMiddleware,
    mockMiddleware,
  );
}
