// Puerta única a la IA, solo desde el backend: elige el proveedor y convierte sus errores en respuestas
// que la web puede mostrar. La llave es la que guardó administración o la de Claude del servidor.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import { HttpException, Injectable, Logger } from '@nestjs/common';
import OpenAI from 'openai';
import { z } from 'zod';
import { AiFailure, describeFailure, hasCredentials } from './ai-errors';
import { ClaudeProvider } from './claude';
import { CompatibleProvider } from './openai-compatible';
import {
  type AiProvider,
  COMPATIBLE_URL,
  type Conversation,
  type ModelInfo,
  type Prompt,
  type ProviderId,
} from './providers';

/** El modelo con la llave del servidor (decisión 010). */
export const SERVER_MODEL = 'claude-haiku-5-5';

/** Con qué IA hablar. Sin `key` se usan las credenciales de Claude del servidor. */
export type AiTarget = { provider: ProviderId; model: string; key?: string };

const TIMEOUT_MS = 90_000;

function providerFor({ provider, model, key }: AiTarget): AiProvider {
  if (provider === 'anthropic') {
    const credentials = key ? { apiKey: key, authToken: null } : {};
    return new ClaudeProvider(new Anthropic({ ...credentials, timeout: TIMEOUT_MS }), model);
  }
  const client = new OpenAI({
    apiKey: key,
    baseURL: COMPATIBLE_URL[provider],
    // Que no tome la organización de OPENAI_* del servidor.
    organization: null,
    project: null,
    timeout: TIMEOUT_MS,
  });
  return new CompatibleProvider(
    client,
    model,
    provider === 'openai' ? 'max_completion_tokens' : 'max_tokens',
  );
}

@Injectable()
export class AiClient {
  private readonly logger = new Logger(AiClient.name);
  /** Si el servidor trae su propia llave de Claude. */
  readonly serverKey = hasCredentials();

  private async call<T>(what: string, request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (e) {
      this.logger.warn(`${what}: ${e instanceof Error ? e.message : String(e)}`);
      const failure = describeFailure(e);
      if (!failure) throw e;
      throw new HttpException(
        { statusCode: failure.status, message: failure.message },
        failure.status,
      );
    }
  }

  json<S extends z.ZodType>(
    what: string,
    schema: S,
    input: Prompt,
    target: AiTarget,
  ): Promise<z.infer<S>> {
    return this.call(what, () => providerFor(target).json(schema, input));
  }

  text(what: string, input: Prompt, target: AiTarget): Promise<string> {
    return this.call(what, () => providerFor(target).text(input));
  }

  /** Respuesta en texto después de que la IA usa las herramientas que necesite. */
  withTools(what: string, input: Conversation, target: AiTarget): Promise<string> {
    return this.call(what, () => providerFor(target).withTools(input));
  }

  models(target: Omit<AiTarget, 'model'>): Promise<ModelInfo[]> {
    return this.call('modelos', () => providerFor({ ...target, model: '' }).models());
  }

  /** Prueba real y mínima: que la llave sirva y que el modelo responda en JSON y use herramientas. */
  async test(target: AiTarget): Promise<void> {
    await this.call('prueba', async () => {
      const ai = providerFor(target);
      const limits = { maxTokens: 1024, effort: 'low' as const };
      await ai.json(z.object({ ok: z.boolean() }), {
        system: 'Es una prueba de conexión.',
        prompt: 'Responde con ok en true.',
        ...limits,
      });
      let used = false;
      await ai.withTools({
        system: 'Es una prueba de conexión. Usa siempre la herramienta.',
        messages: [{ role: 'user', content: '¿Cuántas horas hay? Consúltalo con la herramienta.' }],
        tools: [
          betaZodTool({
            name: 'horas',
            description: 'Devuelve cuántas horas hay',
            inputSchema: z.object({}),
            run: () => {
              used = true;
              return '3 horas';
            },
          }),
        ],
        ...limits,
      });
      if (!used) throw new AiFailure(502, 'Ese modelo no consulta los reportes; elige otro');
    });
  }
}
