// Aviso de privacidad del usuario del token: el vigente y si ya lo aceptó. La aceptación se guarda
// con la fecha, la versión, el texto que leyó y si fue en el agente o en la web.
import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { readSettings } from '../admin/admin.controller';
import { type AuthUser, JwtAuthGuard } from '../auth/roles';
import { PrismaService } from '../common/prisma.service';
import { buildNotice } from './notice';

class AcceptDto {
  @IsString()
  @IsNotEmpty()
  version: string;
}

@Controller('me/privacy')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class PrivacyController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async status(@Req() { user }: { user: AuthUser }) {
    const notice = await this.notice();
    const accepted =
      notice &&
      (await this.prisma.privacyAcceptance.findUnique({
        where: { userId_version: { userId: user.sub, version: notice.version } },
      }));
    return { notice, accepted_at: accepted?.acceptedAt.toISOString() ?? null };
  }

  @Post()
  @HttpCode(200)
  async accept(@Body() { version }: AcceptDto, @Req() { user }: { user: AuthUser }) {
    const notice = await this.notice();
    if (notice?.version !== version) {
      throw new ConflictException('El aviso de privacidad cambió; léelo otra vez');
    }
    // Una segunda aceptación (en la web y en el agente) no mueve la fecha de la primera.
    const { acceptedAt } = await this.prisma.privacyAcceptance.upsert({
      where: { userId_version: { userId: user.sub, version } },
      create: {
        userId: user.sub,
        version,
        text: notice.text,
        source: user.aid ? 'AGENT' : 'WEB',
      },
      update: {},
    });
    return { notice, accepted_at: acceptedAt.toISOString() };
  }

  private async notice() {
    return buildNotice((await readSettings(this.prisma)).privacy_notice);
  }
}
