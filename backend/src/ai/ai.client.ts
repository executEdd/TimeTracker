// Cliente de Claude (decisión 010): Claude Haiku 5.5 por la API de Anthropic, solo desde el
// backend. La llave sale de ANTHROPIC_API_KEY en backend/.env (en desarrollo también sirve
// `ant auth login`). Sin credenciales, `enabled` es false y la web oculta las funciones de IA.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { BetaRunnableTool } from '@anthropic-ai/sdk/lib/tools/BetaRunnableTool';
import {
  BadGatewayException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { z } from 'zod';
import { describeFailure, hasCredentials } from './ai-errors';

export const AI_MODEL = 'claude-haiku-5-5';

/** Cuántas vueltas de herramientas puede dar una pregunta, como tope de costo. */
const MAX_TOOL_ROUNDS = 6;

type Effort = 'low' | 'medium' | 'high';

/** Un error de la API como respuesta HTTP con un mensaje que la web puede mostrar. */
function toHttpError(e: unknown): Error {
  if (e instanceof HttpException) return e;
  const failure = describeFailure(e);
  if (failure?.status === 503) return new ServiceUnavailableException(failure.message);
  if (failure) return new BadGatewayException(failure.message);
  return e instanceof Error ? e : new Error(String(e));
}

type Reply = { stop_reason: string | null; content: { type: string }[] };

/** El texto de la respuesta. Con thinking, los primeros bloques pueden ser `thinking`. */
function textOf(reply: Reply): string {
  if (reply.stop_reason === 'refusal') {
    throw new UnprocessableEntityException('La IA no quiso responder esta solicitud');
  }
  const text = reply.content
    .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
  if (!text) throw new BadGatewayException('La IA no devolvió respuesta');
  return text;
}

@Injectable()
export class AiClient {
  private readonly logger = new Logger(AiClient.name);
  private client?: Anthropic;
  readonly enabled = hasCredentials();

  private get anthropic(): Anthropic {
    if (!this.enabled) {
      throw new ServiceUnavailableException('La IA no está configurada en este servidor');
    }
    this.client ??= new Anthropic();
    return this.client;
  }

  private async call<T>(what: string, request: () => PromiseLike<T>): Promise<T> {
    try {
      return await request();
    } catch (e) {
      const error = toHttpError(e);
      this.logger.warn(`${what}: ${e instanceof Error ? e.message : String(e)}`);
      throw error;
    }
  }

  /** Respuesta JSON con la forma de `schema` (structured outputs). */
  async json<S extends z.ZodType>(
    what: string,
    schema: S,
    input: { system: string; prompt: string; maxTokens: number; effort: Effort },
  ): Promise<z.infer<S>> {
    const reply = await this.call(what, () =>
      this.anthropic.messages.parse({
        model: AI_MODEL,
        max_tokens: input.maxTokens,
        system: input.system,
        messages: [{ role: 'user', content: input.prompt }],
        output_config: { effort: input.effort, format: zodOutputFormat(schema) },
      }),
    );
    if (reply.stop_reason === 'refusal') {
      throw new UnprocessableEntityException('La IA no quiso responder esta solicitud');
    }
    if (reply.parsed_output == null) {
      throw new BadGatewayException('La IA respondió en un formato inesperado');
    }
    return reply.parsed_output as z.infer<S>;
  }

  /** Respuesta en texto. */
  async text(
    what: string,
    input: { system: string; prompt: string; maxTokens: number; effort: Effort },
  ): Promise<string> {
    const reply = await this.call(what, () =>
      this.anthropic.messages.create({
        model: AI_MODEL,
        max_tokens: input.maxTokens,
        system: input.system,
        messages: [{ role: 'user', content: input.prompt }],
        output_config: { effort: input.effort },
      }),
    );
    return textOf(reply);
  }

  /** Respuesta en texto después de que la IA usa las herramientas que necesite. */
  async withTools(
    what: string,
    input: {
      system: string;
      messages: Anthropic.Beta.BetaMessageParam[];
      // biome-ignore lint/suspicious/noExplicitAny: cada herramienta tiene su propio tipo de entrada
      tools: BetaRunnableTool<any>[];
      maxTokens: number;
      effort: Effort;
    },
  ): Promise<string> {
    const reply = await this.call(what, () =>
      this.anthropic.beta.messages.toolRunner({
        model: AI_MODEL,
        max_tokens: input.maxTokens,
        system: input.system,
        messages: input.messages,
        tools: input.tools,
        max_iterations: MAX_TOOL_ROUNDS,
        output_config: { effort: input.effort },
      }),
    );
    return textOf(reply);
  }
}
