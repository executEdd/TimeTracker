import type { PrismaService } from '../common/prisma.service';
import { currentUser } from './current-token';
import type { AuthUser } from './roles';

type Row = { active: boolean; tokenVersion: number; role: AuthUser['role'] } | null;
const prismaWith = (row: Row) =>
  ({ user: { findUnique: async () => row } }) as unknown as PrismaService;

const token: AuthUser = { sub: 'u1', email: 'c1@x.test', role: 'SUPERVISOR', ver: 3, aid: 'a1' };

describe('token vigente', () => {
  it('sirve con la cuenta activa y la misma versión', async () => {
    const row = { active: true, tokenVersion: 3, role: 'SUPERVISOR' as const };
    expect(await currentUser(prismaWith(row), token)).toEqual(token);
  });

  it('toma el rol actual de la base, no el que quedó en el token', async () => {
    const row = { active: true, tokenVersion: 3, role: 'OPERATOR' as const };
    expect((await currentUser(prismaWith(row), token))?.role).toBe('OPERATOR');
  });

  it('no sirve si la cuenta se desactivó, se cerró la sesión o ya no existe', async () => {
    expect(
      await currentUser(prismaWith({ active: false, tokenVersion: 3, role: 'SUPERVISOR' }), token),
    ).toBeNull();
    expect(
      await currentUser(prismaWith({ active: true, tokenVersion: 4, role: 'SUPERVISOR' }), token),
    ).toBeNull();
    expect(await currentUser(prismaWith(null), token)).toBeNull();
  });
});
