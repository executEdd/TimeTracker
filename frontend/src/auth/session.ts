// Sesión del usuario: el token JWT y sus datos básicos. En el navegador va en localStorage; en la
// ventana del agente, solo en memoria, porque el token (30 días) ya lo guarda cifrado el agente.
import { isDesktop } from '../desktop/bridge';

export type Role = 'OPERATOR' | 'SUPERVISOR' | 'ADMIN' | 'SUPERUSER';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface Session {
  token: string;
  user: SessionUser;
}

const STORAGE_KEY = 'timetracker.session';
let desktopSession: Session | null = null;

export function getSession(): Session | null {
  if (isDesktop()) return desktopSession;
  // En las pruebas que dibujan en Node no hay localStorage: sin sesión.
  if (typeof localStorage === 'undefined') return null;
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as Session) : null;
}

export function setSession(session: Session): void {
  if (isDesktop()) desktopSession = session;
  else localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

/** Conversaciones con Conti guardadas en la pestaña (`conti.chat.<usuario>`). */
export const CONTI_CHAT_PREFIX = 'conti.chat.';

export function clearSession(): void {
  if (isDesktop()) desktopSession = null;
  else localStorage.removeItem(STORAGE_KEY);
  // Lo que alguien habló con Conti no lo ve quien entre después en la misma pestaña.
  if (typeof sessionStorage === 'undefined') return;
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith(CONTI_CHAT_PREFIX)) sessionStorage.removeItem(key);
  }
}

// Una sección sin `roles` la ve cualquiera; con `roles`, solo esos roles.
export function canSee(roles: readonly Role[] | undefined, user: SessionUser | null): boolean {
  return !roles || (user !== null && roles.includes(user.role));
}

/** Los roles que editan el catálogo, los ajustes, los usuarios y las tarifas (como en el backend). */
export const ADMIN_ROLES: readonly Role[] = ['ADMIN', 'SUPERUSER'];

export const isAdmin = (user: SessionUser | null | undefined) => canSee(ADMIN_ROLES, user ?? null);

/** La rentabilidad (costos, tarifas, ingreso y margen) solo la ven ADMIN y SUPERUSER. */
export const canSeeProfitability = isAdmin;
