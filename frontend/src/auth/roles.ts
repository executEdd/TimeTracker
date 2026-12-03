import type { Role } from './session';

export const ROLE_LABELS: Record<Role, string> = {
  OPERATOR: 'Operador',
  SUPERVISOR: 'Supervisor',
  ADMIN: 'Administrador',
  SUPERUSER: 'Superusuario',
};

export const ROLES = Object.keys(ROLE_LABELS) as Role[];
