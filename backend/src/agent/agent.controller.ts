// GET /agent/summary?date=: el "Hoy" del panel del agente. Suma los bloques del día (automáticos,
// ajustados y manuales; no los descartados) y cuenta los que siguen "Sin clasificar".
import { BadRequestException, Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { type AuthUser, JwtAuthGuard } from '../auth/roles';
import { localToday } from '../common/local-day';
import { PrismaService } from '../common/prisma.service';

@Controller('agent')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class AgentController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('summary')
  async summary(@Req() req: { user: AuthUser }, @Query('date') date?: string) {
    const day = date ?? localToday();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new BadRequestException('date debe ser AAAA-MM-DD');

    const blocks = await this.prisma.block.findMany({
      where: {
        userId: req.user.sub,
        date: new Date(`${day}T00:00:00Z`),
        status: { not: 'DISCARDED' },
      },
      select: { measuredSeconds: true, adjustedSeconds: true, clientId: true },
    });

    return {
      date: day,
      total_seconds: blocks.reduce((s, b) => s + (b.adjustedSeconds ?? b.measuredSeconds), 0),
      unclassified_blocks: blocks.filter((b) => !b.clientId).length,
    };
  }
}
