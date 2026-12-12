// Protege /ingest: el JWT del login, vigente (ver current-token.ts).
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../common/prisma.service';
import { currentUser } from './current-token';
import type { AuthUser } from './roles';

@Injectable()
export class AgentTokenGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined>; user?: AuthUser }>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException();
    const payload = await this.jwt.verifyAsync<AuthUser>(token).catch(() => null);
    const user = payload && (await currentUser(this.prisma, payload));
    if (!user) throw new UnauthorizedException();
    req.user = user;
    return true;
  }
}
