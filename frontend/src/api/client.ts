// Cliente de la API. Los tipos salen de shared/api.openapi.yaml: después de cambiarlo, corre `pnpm gen:api`.
export type { components, paths } from './schema';

export const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? '/api';
