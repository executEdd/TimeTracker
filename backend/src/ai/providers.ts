// Las IA que puede elegir el despacho (decisión 016) y qué modelos de cada una sirven para Conti. Sin
// nombres de modelos escritos aquí: cambian seguido, así que se piden a cada proveedor.
import type { BetaRunnableTool } from '@anthropic-ai/sdk/lib/tools/BetaRunnableTool';
import type { z } from 'zod';

export const PROVIDER_IDS = ['anthropic', 'openai', 'gemini', 'openrouter'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

/** Los que usan el formato de la API de OpenAI. Las direcciones son fijas, nunca las escribe nadie. */
export const COMPATIBLE_URL: Record<Exclude<ProviderId, 'anthropic'>, string> = {
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/',
  openrouter: 'https://openrouter.ai/api/v1',
};

export type Effort = 'low' | 'medium' | 'high';
export type Prompt = { system: string; prompt: string; maxTokens: number; effort: Effort };
export type Turn = { role: 'user' | 'assistant'; content: string };
export type Conversation = {
  system: string;
  messages: Turn[];
  // biome-ignore lint/suspicious/noExplicitAny: cada herramienta tiene su propio tipo de entrada
  tools: BetaRunnableTool<any>[];
  maxTokens: number;
  effort: Effort;
};

/** Cuántas vueltas de herramientas puede dar una pregunta, como tope de costo. */
export const MAX_TOOL_ROUNDS = 6;

/** Lo que Conti necesita de una IA. */
export interface AiProvider {
  json<S extends z.ZodType>(schema: S, input: Prompt): Promise<z.infer<S>>;
  text(input: Prompt): Promise<string>;
  withTools(input: Conversation): Promise<string>;
  models(): Promise<ModelInfo[]>;
}

export type ModelInfo = {
  id: string;
  created?: number;
  // Solo OpenRouter:
  supported_parameters?: string[];
  architecture?: { output_modalities?: string[] };
};

/** Voz, imagen, búsqueda y demás modelos que no conversan. */
const NOT_CHAT =
  /audio|realtime|tts|transcri|whisper|speech|voice|live|image|imagen|dall|sora|veo|video|embed|moderation|search|rerank|guard|instruct|babbage|davinci|aqa|computer-use|robotics|banana/i;

/** Los modelos que sirven para conversar, del más nuevo al más viejo. */
export function chatModels(models: ModelInfo[]): string[] {
  const usable = models
    .filter((m) => !NOT_CHAT.test(m.id))
    // OpenRouter dice qué acepta cada uno; sin herramientas no puede consultar los reportes.
    .filter((m) => !m.supported_parameters || m.supported_parameters.includes('tools'))
    .filter((m) => !m.architecture?.output_modalities?.some((output) => output !== 'text'))
    .sort(
      (a, b) =>
        (b.created ?? 0) - (a.created ?? 0) || b.id.localeCompare(a.id, 'en', { numeric: true }),
    )
    // Gemini los llama "models/gemini-…".
    .map((m) => m.id.replace(/^models\//, ''));
  return [...new Set(usable)];
}

/** El más nuevo de los económicos (mini, flash, haiku; "gemini" no cuenta como mini), sin versiones de prueba ni fechadas, ni
 * variantes de OpenRouter como ":batch". */
export function suggestedModel(ids: string[]): string | null {
  const cheap = ids.filter((id) => /(^|[^a-z])mini\b|flash|haiku/i.test(id));
  const stable = cheap.filter(
    (id) => !/:|preview|exp|beta|lite|free|latest|\d{4}-?\d{2}/i.test(id),
  );
  // En OpenRouter hay cientos: primero los de marcas conocidas.
  const known = stable.find((id) => /^(openai|google|anthropic)\//.test(id));
  return known ?? stable[0] ?? cheap[0] ?? ids[0] ?? null;
}
