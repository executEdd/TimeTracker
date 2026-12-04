// IA de la web (decisión 010). Se pregunta una vez por carga si está configurada en el servidor;
// sin ella (o sin conexión con el backend), la web no muestra sus botones.
import { useEffect, useState } from 'react';
import { api } from '../api/client';

let status: Promise<boolean> | null = null;

export function aiEnabled(): Promise<boolean> {
  status ??= api.GET('/ai/status').then(
    ({ data }) => data?.enabled ?? false,
    () => false,
  );
  return status;
}

export function useAiEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let live = true;
    aiEnabled().then((value) => live && setEnabled(value));
    return () => {
      live = false;
    };
  }, []);
  return enabled;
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
