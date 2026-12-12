// La web corre en dos lados: en el navegador y en la ventana "Dashboard" del agente (Tauri). Ahí el
// agente deja su configuración en `window` antes de cargar la página, y la sesión es la suya.
// Los comandos son los mismos tipos que usa la UI del agente (tauri-specta).
import { commands } from '@agent/bindings';

interface DesktopConfig {
  apiBaseUrl: string;
}

declare global {
  interface Window {
    __TIMETRACKER_DESKTOP__?: DesktopConfig;
  }
}

/** Configuración del agente, o `null` en el navegador. */
export const desktopConfig = (): DesktopConfig | null =>
  (typeof window !== 'undefined' && window.__TIMETRACKER_DESKTOP__) || null;

export const isDesktop = () => desktopConfig() !== null;

/** Inicia la sesión del agente; con ella, la página se vuelve a cargar. Devuelve el error, si hay. */
export async function desktopLogin(email: string, password: string): Promise<string | null> {
  try {
    await commands.login(email, password);
    return null;
  } catch (e) {
    return typeof e === 'string' ? e : 'No se pudo iniciar sesión';
  }
}

/** Se aceptó el aviso de privacidad en esta ventana: el agente ya puede registrar. */
export const privacyAccepted = () => commands.refreshPrivacy();

/** El backend ya no acepta el token: el agente cierra la sesión y la página se vuelve a cargar. */
export async function rejectToken(token: string): Promise<void> {
  await commands.dashboardTokenRejected(token);
  window.location.reload();
}
