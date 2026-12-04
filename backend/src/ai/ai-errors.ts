// Credenciales y errores de la API de Claude, sin Nest, para probarlos solos.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';

/** Si hay con qué llamar a la API: una llave, un token o un perfil de `ant auth login`. */
export function hasCredentials(env: NodeJS.ProcessEnv = process.env, home = homedir()): boolean {
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_PROFILE) return true;
  return existsSync(join(home, '.config', 'anthropic'));
}

/** Cómo responderle a la web cuando falla la API: 503 si es de configuración o momentáneo, 502 si no. */
export type AiFailure = { status: 502 | 503; message: string };

export function describeFailure(e: unknown): AiFailure | null {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
    return { status: 503, message: 'La llave de la IA no es válida (ANTHROPIC_API_KEY)' };
  }
  if (e instanceof Anthropic.RateLimitError) {
    return { status: 503, message: 'La IA está ocupada; inténtalo en un momento' };
  }
  if (e instanceof Anthropic.APIConnectionError) {
    return { status: 503, message: 'Sin conexión con el servicio de IA' };
  }
  if (e instanceof Anthropic.APIError) {
    return { status: 502, message: `El servicio de IA respondió con un error (${e.status})` };
  }
  return null;
}
