// Sesión del usuario en el navegador: el token JWT y los datos básicos del usuario, en localStorage.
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

export function getSession(): Session | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as Session) : null;
}

export function setSession(session: Session): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(STORAGE_KEY);
}

// Una sección sin `roles` la ve cualquiera; con `roles`, solo esos roles.
export function canSee(roles: readonly Role[] | undefined, user: SessionUser | null): boolean {
  return !roles || (user !== null && roles.includes(user.role));
}
