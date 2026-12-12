// Conti con ChatGPT, Gemini u OpenRouter: los tres aceptan el formato de "chat completions" de OpenAI.
// No usa funciones propias de cada uno (respuestas con esquema, nivel de esfuerzo), para que sirva
// cualquier modelo que sepa usar herramientas.
import type OpenAI from 'openai';
import { z } from 'zod';
import { empty, malformed, refused } from './ai-errors';
import {
  type AiProvider,
  type Conversation,
  MAX_TOOL_ROUNDS,
  type ModelInfo,
  type Prompt,
} from './providers';

type Messages = OpenAI.Chat.ChatCompletionMessageParam[];

/** Los modelos que razonan gastan parte de este tope antes de empezar a responder. */
const MIN_TOKENS = 4096;

/** El primer objeto JSON del texto: algunos modelos lo envuelven en ``` o en una frase. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    return undefined;
  }
}

export class CompatibleProvider implements AiProvider {
  constructor(
    private readonly client: OpenAI,
    private readonly model: string,
    /** Los modelos nuevos de OpenAI ya no aceptan `max_tokens`; los demás proveedores, sí. */
    private readonly limitField: 'max_tokens' | 'max_completion_tokens' = 'max_tokens',
  ) {}

  private async complete(
    messages: Messages,
    maxTokens: number,
    tools?: OpenAI.Chat.ChatCompletionTool[],
  ) {
    const reply = await this.client.chat.completions.create({
      model: this.model,
      messages,
      [this.limitField]: Math.max(maxTokens, MIN_TOKENS),
      ...(tools?.length ? { tools } : {}),
    });
    const choice = reply.choices?.[0];
    if (!choice) throw empty();
    if (choice.finish_reason === 'content_filter' || choice.message.refusal) throw refused();
    return choice.message;
  }

  async json<S extends z.ZodType>(schema: S, input: Prompt): Promise<z.infer<S>> {
    const messages: Messages = [
      {
        role: 'system',
        content: `${input.system}\n\nResponde solo con un objeto JSON, sin texto alrededor, que cumpla este esquema:\n${JSON.stringify(z.toJSONSchema(schema))}`,
      },
      { role: 'user', content: input.prompt },
    ];
    for (let attempt = 0; attempt < 2; attempt++) {
      const content = (await this.complete(messages, input.maxTokens)).content ?? '';
      const result = schema.safeParse(parseJson(content));
      if (result.success) return result.data;
      messages.push(
        { role: 'assistant', content: content || '(vacío)' },
        { role: 'user', content: 'Eso no cumple el esquema. Responde otra vez, solo con el JSON.' },
      );
    }
    throw malformed();
  }

  async text(input: Prompt): Promise<string> {
    const { content } = await this.complete(
      [
        { role: 'system', content: input.system },
        { role: 'user', content: input.prompt },
      ],
      input.maxTokens,
    );
    if (!content?.trim()) throw empty();
    return content.trim();
  }

  async withTools(input: Conversation): Promise<string> {
    const byName = new Map(
      input.tools.flatMap((tool) =>
        'input_schema' in tool
          ? [[tool.name, { ...tool, schema: tool.input_schema }] as const]
          : [],
      ),
    );
    const tools = [...byName].map(([name, tool]) => ({
      type: 'function' as const,
      function: {
        name,
        description: 'description' in tool ? tool.description : undefined,
        parameters: tool.schema as Record<string, unknown>,
      },
    }));
    const messages: Messages = [{ role: 'system', content: input.system }, ...input.messages];
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const reply = await this.complete(messages, input.maxTokens, tools);
      if (!reply.tool_calls?.length) {
        if (!reply.content?.trim()) throw empty();
        return reply.content.trim();
      }
      // Tal como llegó: Gemini exige de vuelta los datos propios que agrega a cada llamada.
      messages.push(reply);
      for (const call of reply.tool_calls) {
        const tool = call.type === 'function' ? byName.get(call.function.name) : undefined;
        let content: string;
        try {
          if (!tool || call.type !== 'function') throw new Error('Esa herramienta no existe');
          const output = await tool.run(tool.parse(JSON.parse(call.function.arguments || '{}')));
          content = typeof output === 'string' ? output : JSON.stringify(output);
        } catch (e) {
          // Vuelve a la IA como texto, para que corrija la llamada.
          content = `Error: ${e instanceof Error ? e.message : String(e)}`;
        }
        messages.push({ role: 'tool', tool_call_id: call.id, content });
      }
    }
    throw empty();
  }

  async models(): Promise<ModelInfo[]> {
    const models: ModelInfo[] = [];
    for await (const model of this.client.models.list()) models.push(model as ModelInfo);
    return models;
  }
}
