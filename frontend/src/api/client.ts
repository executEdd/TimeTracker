// Cliente de la API. Los tipos salen de shared/api.openapi.yaml: después de cambiarlo, corre `pnpm gen:api`.
import createClient from 'openapi-fetch';
import type { paths } from './schema';

export type { components, paths } from './schema';

export const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? '/api';

export const api = createClient<paths>({ baseUrl: API_BASE_URL });
