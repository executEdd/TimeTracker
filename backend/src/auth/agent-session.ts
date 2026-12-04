// Una cuenta, un agente: qué pasa cuando una instalación del agente pide entrar con una cuenta.
// Sin Nest ni Prisma en tiempo de ejecución, para probarlo como función pura.

/** Lo que decide el login del agente frente al apartado actual de la cuenta. */
export type LeaseDecision = 'create' | 'renew' | 'conflict';

/**
 * - Sin apartado: se crea.
 * - Apartada por la misma instalación (`agentId`): se renueva. Así se vuelve a entrar al vencer
 *   el token, al reiniciar el agente o tras un cierre de Windows sin "Salir".
 * - Apartada por otra instalación: conflicto (409). No vence por tiempo: solo la libera esa
 *   instalación al cerrar sesión o cerrar el agente.
 */
export function leaseDecision(
  existing: { agentId: string } | null,
  agentId: string,
): LeaseDecision {
  if (!existing) return 'create';
  return existing.agentId === agentId ? 'renew' : 'conflict';
}
