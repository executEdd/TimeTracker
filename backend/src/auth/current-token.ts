// Un token sirve mientras la cuenta esté activa y su versión siga vigente: al cerrar sesión en el
// agente sube `tokenVersion` y todos los tokens anteriores de la cuenta dejan de servir. El rol se
// lee de la base en cada petición: el token del agente dura 30 días y un cambio de rol no debe
// esperar a que venza.
import type { PrismaService } from '../common/prisma.service';
import type { AuthUser } from './roles';

/** El usuario del token con su rol actual, o null si el token ya no sirve. */
export async function currentUser(
  prisma: PrismaService,
  payload: AuthUser,
): Promise<AuthUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { active: true, tokenVersion: true, role: true },
  });
  if (!user?.active || payload.ver !== user.tokenVersion) return null;
  return { ...payload, role: user.role };
}
