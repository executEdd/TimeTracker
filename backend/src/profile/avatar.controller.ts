// Foto de perfil del usuario del token. Es opcional y la ven todos los que entran. La web la manda ya
// recortada a un cuadro pequeño; aquí solo se comprueba que sea una imagen y que no pese de más.
import { Body, Controller, Delete, Get, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Matches, MaxLength } from 'class-validator';
import { type AuthUser, JwtAuthGuard } from '../auth/roles';
import { PrismaService } from '../common/prisma.service';

class AvatarDto {
  @MaxLength(100_000)
  @Matches(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/)
  image: string;
}

@Controller()
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class AvatarController {
  constructor(private readonly prisma: PrismaService) {}

  /** Las fotos de los usuarios activos, para reconocer a cada quien. */
  @Get('avatars')
  async all() {
    const rows = await this.prisma.userAvatar.findMany({ where: { user: { active: true } } });
    return rows.map(({ userId, image }) => ({ user_id: userId, image }));
  }

  @Get('me/avatar')
  async get(@Req() { user }: { user: AuthUser }) {
    const row = await this.prisma.userAvatar.findUnique({ where: { userId: user.sub } });
    return { image: row?.image ?? null };
  }

  @Put('me/avatar')
  async save(@Body() { image }: AvatarDto, @Req() { user }: { user: AuthUser }) {
    await this.prisma.userAvatar.upsert({
      where: { userId: user.sub },
      create: { userId: user.sub, image },
      update: { image },
    });
    return { image };
  }

  @Delete('me/avatar')
  async remove(@Req() { user }: { user: AuthUser }) {
    await this.prisma.userAvatar.deleteMany({ where: { userId: user.sub } });
    return { image: null };
  }
}
