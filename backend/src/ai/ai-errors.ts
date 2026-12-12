// Credenciales y errores de las API de IA, sin Nest, para probarlos solos.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

/** Si el servidor trae su propia llave de Claude: una llave, un token o un perfil de `ant auth login`. */
export function hasCredentials(env: NodeJS.ProcessEnv = process.env, home = homedir()): boolean {
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_PROFILE) return true;
  return existsSync(join(home, '.config', 'anthropic'));
}

/**
 * Cómo responderle a la web cuando falla la IA: 503 si es de configuración o momentáneo, 502 si la
 * respuesta no sirve y 422 si no quiso responder.
 */
export class AiFailure extends Error {
  constructor(
    readonly status: 422 | 502 | 503,
    message: string,
  ) {
    super(message);
  }
}

export const refused = () => new AiFailure(422, 'La IA no quiso responder esta solicitud');
export const empty = () => new AiFailure(502, 'La IA no devolvió respuesta');
export const malformed = () => new AiFailure(502, 'La IA respondió en un formato inesperado');

/** El error de cualquiera de los dos SDK en palabras para el usuario, o null si no es de la API. */
export function describeFailure(e: unknown): AiFailure | null {
  if (e instanceof AiFailure) return e;
  if (!(e instanceof Anthropic.APIError || e instanceof OpenAI.APIError)) return null;
  const { status, message } = e;
  if (status === undefined) return new AiFailure(503, 'Sin conexión con el servicio de IA');
  // Gemini responde 400, no 401, cuando la llave no sirve.
  if (status === 401 || status === 403 || (status === 400 && /api[ _-]?key/i.test(message))) {
    return new AiFailure(503, 'La llave de la IA no es válida o ya no sirve');
  }
  if (status === 402 || /insufficient_quota|credit balance|billing/i.test(message)) {
    return new AiFailure(503, 'La cuenta de IA no tiene crédito');
  }
  if (status === 429) return new AiFailure(503, 'La IA está ocupada; inténtalo en un momento');
  if (status === 400 || status === 404) {
    return new AiFailure(502, `La IA no aceptó la consulta con ese modelo (${status})`);
  }
  return new AiFailure(502, `El servicio de IA respondió con un error (${status})`);
}
