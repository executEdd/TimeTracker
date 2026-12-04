// Un token sirve mientras la cuenta esté activa y su versión siga vigente: al cerrar sesión en el
// agente sube `tokenVersion` y todos los tokens anteriores de la cuenta dejan de servir.
import type { PrismaService } from '../common/prisma.service';
import type { AuthUser } from './roles';

export async function isCurrentToken(prisma: PrismaService, payload: AuthUser): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { active: true, tokenVersion: true },
  });
  return !!user?.active && payload.ver === user.tokenVersion;
}
