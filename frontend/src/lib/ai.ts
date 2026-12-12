// IA de la web (decisiones 010 y 016). Al entrar se pregunta si el usuario la puede usar; si no (o sin
// conexión con el backend), la web no muestra sus botones.
import { api } from '../api/client';
import { createStore } from './store';

/** null mientras no se sabe. */
const enabled = createStore<boolean | null>(null);
export const useAiStatus = enabled.use;
export const useAiEnabled = () => enabled.use() === true;

export async function loadAiStatus(): Promise<void> {
  const { data } = await api.GET('/ai/status').catch(() => ({ data: undefined }));
  enabled.set(data?.enabled ?? null);
}

/** Al entrar: lo del usuario anterior no vale. */
export function startAi() {
  enabled.set(null);
  loadAiStatus();
}

/** Separa una respuesta en párrafos y viñetas ("- …"), para mostrarla sin interpretar HTML. */
export function paragraphsOf(text: string): { bullet: boolean; text: string }[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const bullet = /^[-•*]\s+/.test(line);
      return { bullet, text: (bullet ? line.replace(/^[-•*]\s+/, '') : line).replace(/\*\*/g, '') };
    });
}
