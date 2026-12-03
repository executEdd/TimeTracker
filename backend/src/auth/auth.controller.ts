import { Body, Controller, Get, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiBearerAuth } from '@nestjs/swagger';
import { compare } from 'bcryptjs';
import { IsEmail, IsString } from 'class-validator';
import { PrismaService } from '../common/prisma.service';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from './roles';

class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;
}

const publicUser = { id: true, name: true, email: true, role: true } as const;

@Controller()
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  @Post('auth/login')
  async login(@Body() { email, password }: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user?.active || !(await compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }
    const payload: AuthUser = { sub: user.id, email: user.email, role: user.role };
    return {
      access_token: await this.jwt.signAsync(payload, { expiresIn: '12h' }),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  me(@Req() req: { user: AuthUser }) {
    return this.prisma.user.findUniqueOrThrow({ where: { id: req.user.sub }, select: publicUser });
  }

  @Get('users')
  @ApiBearerAuth()
  @Roles('ADMIN', 'SUPERUSER')
  @UseGuards(JwtAuthGuard, RolesGuard)
  users() {
    return this.prisma.user.findMany({
      select: { ...publicUser, active: true },
      orderBy: { name: 'asc' },
    });
  }
}
