// POST /me/telegram-link: código de un solo uso para vincular el chat de Telegram del usuario.
import { Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { type AuthUser, JwtAuthGuard } from '../auth/roles';
import { TelegramService } from './telegram.service';

@Controller('me')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class TelegramController {
  constructor(private readonly telegram: TelegramService) {}

  @Post('telegram-link')
  createLink(@Req() req: { user: AuthUser }) {
    return this.telegram.createLinkCode(req.user.sub);
  }
}
