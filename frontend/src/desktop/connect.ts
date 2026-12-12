// Arranque dentro del agente: toma su token, pide el usuario a la API y lo deja como sesión.
import { commands, events } from '@agent/bindings';
import { api } from '../api/client';
import { clearSession, setSession } from '../auth/session';

const TIMEOUT_MS = 10_000;

export type DesktopStatus = 'ready' | 'signed-out' | 'offline';
let status: DesktopStatus = 'signed-out';

/** Cómo terminó el arranque: /login lo usa para decir si falta entrar o si no hay conexión. */
export const desktopStatus = () => status;

export async function connectDesktop(): Promise<void> {
  try {
    // Al entrar o salir en la bandeja, la página arranca de nuevo con la sesión que haya.
    await events.sessionChanged.listen(() => window.location.reload());
    // Igual si el aviso de privacidad se acepta en la bandeja, o si hay uno nuevo.
    await events.privacyChanged.listen(() => window.location.reload());

    const token = await commands.dashboardToken();
    if (!token) {
      clearSession();
      status = 'signed-out';
      return;
    }
    const { data } = await api.GET('/me', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Sin datos, un 401 ya recarga la página (ver `api/client.ts`); lo demás es del servidor.
    status = data ? 'ready' : 'offline';
    if (data) setSession({ token, user: data });
  } catch (e) {
    console.error('No se pudo conectar con el servidor:', e);
    status = 'offline';
  }
}
