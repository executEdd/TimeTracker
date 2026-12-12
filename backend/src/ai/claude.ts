// Conti con Claude, por la API de Anthropic.
import type Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod';
import { empty, malformed, refused } from './ai-errors';
import {
  type AiProvider,
  type Conversation,
  MAX_TOOL_ROUNDS,
  type ModelInfo,
  type Prompt,
} from './providers';

type Reply = { stop_reason: string | null; content: { type: string }[] };

/** El texto de la respuesta. Con thinking, los primeros bloques pueden ser `thinking`. */
function textOf(reply: Reply): string {
  if (reply.stop_reason === 'refusal') throw refused();
  const text = reply.content
    .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
  if (!text) throw empty();
  return text;
}

export class ClaudeProvider implements AiProvider {
  constructor(
    private readonly client: Anthropic,
    private readonly model: string,
  ) {}

  private request(input: Prompt) {
    return {
      model: this.model,
      max_tokens: input.maxTokens,
      system: input.system,
      messages: [{ role: 'user' as const, content: input.prompt }],
    };
  }

  async json<S extends z.ZodType>(schema: S, input: Prompt): Promise<z.infer<S>> {
    const reply = await this.client.messages.parse({
      ...this.request(input),
      output_config: { effort: input.effort, format: zodOutputFormat(schema) },
    });
    if (reply.stop_reason === 'refusal') throw refused();
    if (reply.parsed_output == null) throw malformed();
    return reply.parsed_output as z.infer<S>;
  }

  async text(input: Prompt): Promise<string> {
    return textOf(
      await this.client.messages.create({
        ...this.request(input),
        output_config: { effort: input.effort },
      }),
    );
  }

  async withTools(input: Conversation): Promise<string> {
    return textOf(
      await this.client.beta.messages.toolRunner({
        model: this.model,
        max_tokens: input.maxTokens,
        system: input.system,
        messages: input.messages,
        tools: input.tools,
        max_iterations: MAX_TOOL_ROUNDS,
        output_config: { effort: input.effort },
      }),
    );
  }

  async models(): Promise<ModelInfo[]> {
    const models: ModelInfo[] = [];
    for await (const { id, created_at } of this.client.models.list()) {
      models.push({ id, created: Date.parse(created_at) });
    }
    return models;
  }
}
