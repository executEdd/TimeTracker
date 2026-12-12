// Las IA que puede conectar el despacho: cómo se llaman, dónde se saca la llave y a quién llegan los datos.
import type { AiProviderId } from '../api/types';

interface Provider {
  id: AiProviderId;
  name: string;
  /** Empresa que recibe lo que se manda a la IA. */
  company: string;
  keysUrl: string;
  warning?: string;
}

export const AI_PROVIDERS: Provider[] = [
  {
    id: 'anthropic',
    name: 'Claude',
    company: 'Anthropic',
    keysUrl: 'https://platform.claude.com/settings/keys',
  },
  {
    id: 'openai',
    name: 'ChatGPT',
    company: 'OpenAI',
    keysUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    company: 'Google',
    keysUrl: 'https://aistudio.google.com/apikey',
    warning:
      'Usa un proyecto con facturación: en el plan gratuito, Google puede usar los datos para mejorar sus productos.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    company: 'OpenRouter y la empresa del modelo que elijas',
    keysUrl: 'https://openrouter.ai/settings/keys',
    warning: 'Según el modelo, los datos pueden llegar a empresas de otros países.',
  },
];

export const providerOf = (id: AiProviderId | null | undefined) =>
  AI_PROVIDERS.find((p) => p.id === id);
