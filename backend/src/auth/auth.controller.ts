// Sesiones. La web entra con correo y contraseña (POST /auth/login). El agente entra con
// POST /auth/agent/login, que además aparta la cuenta para su instalación: una cuenta, un agente.
// Al cerrar sesión en el agente se cierran también todas las sesiones de la web de esa cuenta
// (sube `tokenVersion`). "Ver mi día" abre la web ya dentro con un código de un solo uso.
import { createHash, randomBytes } from 'node:crypto';
import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { compare } from 'bcryptjs';
import { IsEmail, IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import { PrismaService } from '../common/prisma.service';
import { Prisma, type User } from '../generated/prisma/client';
import { leaseDecision } from './agent-session';
import { AuthUser, JwtAuthGuard } from './roles';

class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;
}

class AgentLoginDto extends LoginDto {
  /** UUID de la instalación del agente (%LOCALAPPDATA%\TimeTracker\agent_id). */
  @IsUUID()
  agent_id: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  machine: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  windows_user: string;
}

class WebCodeDto {
  @IsString()
  @IsNotEmpty()
  code: string;
}

const publicUser = { id: true, name: true, email: true, role: true } as const;
const TOKEN_TTL = '12h';
/** El agente guarda su token cifrado con DPAPI: así no pide la contraseña cada mañana. */
const AGENT_TOKEN_TTL = '30d';
const WEB_CODE_TTL_MS = 60_000;
const hashOf = (code: string) => createHash('sha256').update(code).digest('hex');

@Controller()
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  @Post('auth/login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  async login(@Body() { email, password }: LoginDto) {
    return this.session(await this.checkPassword(email, password));
  }

  /** Login del agente: si otra instalación tiene la cuenta, 409 con dónde está abierta. */
  @Post('auth/agent/login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  async agentLogin(@Body() dto: AgentLoginDto) {
    // La contraseña va primero: el 409 no se le revela a quien no la conoce.
    const user = await this.checkPassword(dto.email, dto.password);
    const holder = await this.takeLease(user.id, dto);
    if (holder) {
      const since = holder.since.toLocaleString('es-MX', {
        timeZone: 'America/Mexico_City',
        dateStyle: 'short',
        timeStyle: 'short',
      });
      throw new ConflictException({
        statusCode: 409,
        message: `Esta cuenta ya está abierta en TimeTracker en otra sesión (usuario de Windows ${holder.windowsUser} en ${holder.machine}, desde ${since}). Cierra la sesión ahí para entrar aquí.`,
        held_by: {
          machine: holder.machine,
          windows_user: holder.windowsUser,
          since: holder.since.toISOString(),
        },
      });
    }
    return this.session(user, dto.agent_id);
  }

  /**
   * Cierre de sesión del agente: libera la cuenta y cierra todas sus sesiones (web y agente).
   * Solo con el token de la instalación que la tiene apartada; si ya no es suya, no toca nada.
   */
  @Post('auth/agent/logout')
  @HttpCode(204)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async agentLogout(@Req() req: { user: AuthUser }) {
    const { sub, aid } = req.user;
    if (!aid) throw new ForbiddenException('Solo el agente cierra la sesión de la cuenta');
    const { count } = await this.prisma.agentSession.deleteMany({
      where: { userId: sub, agentId: aid },
    });
    if (count > 0) {
      await this.prisma.user.update({
        where: { id: sub },
        data: { tokenVersion: { increment: 1 } },
      });
    }
  }

  /** Código de un solo uso (60 s) para que "Ver mi día" abra la web ya con la sesión iniciada. */
  @Post('auth/agent/web-code')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async webCode(@Req() req: { user: AuthUser }) {
    const { sub, aid } = req.user;
    const lease = await this.prisma.agentSession.findUnique({ where: { userId: sub } });
    if (!aid || lease?.agentId !== aid) throw new UnauthorizedException();
    const code = randomBytes(32).toString('base64url');
    await this.prisma.webLoginCode.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    await this.prisma.webLoginCode.create({
      data: {
        codeHash: hashOf(code),
        userId: sub,
        expiresAt: new Date(Date.now() + WEB_CODE_TTL_MS),
      },
    });
    return { code };
  }

  /** Cambia el código de "Ver mi día" por una sesión de la web. Cada código sirve una vez. */
  @Post('auth/web-code/exchange')
  @HttpCode(200)
  async exchange(@Body() { code }: WebCodeDto) {
    // Borrarlo es lo que lo hace de un solo uso: si dos lo intentan, solo uno lo borra.
    const row = await this.prisma.webLoginCode
      .delete({ where: { codeHash: hashOf(code) } })
      .catch(() => null);
    if (!row || row.expiresAt <= new Date()) {
      throw new UnauthorizedException('El enlace venció; ábrelo otra vez desde la bandeja');
    }
    const user = await this.prisma.user.findUnique({ where: { id: row.userId } });
    if (!user?.active) throw new UnauthorizedException();
    return this.session(user);
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  me(@Req() req: { user: AuthUser }) {
    return this.prisma.user.findUniqueOrThrow({ where: { id: req.user.sub }, select: publicUser });
  }

  private async checkPassword(email: string, password: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user?.active || !(await compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }
    return user;
  }

  /** Token (con la versión vigente de la cuenta y, del agente, su instalación) y el usuario. */
  private async session(user: User, agentId?: string) {
    const payload: AuthUser = {
      sub: user.id,
      email: user.email,
      role: user.role,
      ver: user.tokenVersion,
      ...(agentId ? { aid: agentId } : {}),
    };
    return {
      access_token: await this.jwt.signAsync(payload, {
        expiresIn: agentId ? AGENT_TOKEN_TTL : TOKEN_TTL,
      }),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
  }

  /** Aparta la cuenta para esta instalación. Devuelve quién la tiene si es otra. */
  private async takeLease(userId: string, dto: AgentLoginDto) {
    const data = {
      agentId: dto.agent_id,
      machine: dto.machine.trim(),
      windowsUser: dto.windows_user.trim(),
      since: new Date(),
    };
    const existing = await this.prisma.agentSession.findUnique({ where: { userId } });
    const decision = leaseDecision(existing, dto.agent_id);
    if (decision === 'conflict') return existing;
    if (decision === 'renew') {
      const { count } = await this.prisma.agentSession.updateMany({
        where: { userId, agentId: dto.agent_id },
        data,
      });
      if (count === 1) return null;
    }
    // Dos sesiones al mismo tiempo: la clave primaria deja crear solo una; la otra ve el conflicto.
    try {
      await this.prisma.agentSession.create({ data: { userId, ...data } });
      return null;
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      const holder = await this.prisma.agentSession.findUnique({ where: { userId } });
      return holder && holder.agentId !== dto.agent_id ? holder : null;
    }
  }
}
