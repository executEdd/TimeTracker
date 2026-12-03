// GET /agent/summary?date=: el "Hoy" del panel del agente. Mientras no exista la consolidación
// (B4), se calcula con los eventos del día y las actividades manuales: el total registrado y
// cuántos grupos de [proceso] quedarían "Sin clasificar".
import { BadRequestException, Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { type AuthUser, JwtAuthGuard } from '../auth/roles';
import { PrismaService } from '../common/prisma.service';
import { localDayRange, localToday } from './local-day';

@Controller('agent')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class AgentController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('summary')
  async summary(@Req() req: { user: AuthUser }, @Query('date') date?: string) {
    const day = date ?? localToday();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new BadRequestException('date debe ser AAAA-MM-DD');
    const { start, end } = localDayRange(day);
    const userId = req.user.sub;

    const [events, manual] = await Promise.all([
      this.prisma.event.findMany({
        where: { userId, startedAt: { lt: end }, endedAt: { gt: start } },
        select: {
          kind: true,
          startedAt: true,
          endedAt: true,
          idleResolution: true,
          clientId: true,
          processId: true,
        },
      }),
      this.prisma.block.findMany({
        where: {
          userId,
          date: new Date(`${day}T00:00:00Z`),
          origin: 'MANUAL',
          status: { not: 'DISCARDED' },
        },
        select: { measuredSeconds: true, adjustedSeconds: true },
      }),
    ]);

    let totalMs = 0;
    const unclassified = new Set<string>();
    for (const e of events) {
      // El tiempo inactivo descartado no cuenta.
      if (e.kind === 'idle' && e.idleResolution !== 'keep' && e.idleResolution !== 'reassign') {
        continue;
      }
      const from = Math.max(e.startedAt.getTime(), start.getTime());
      const to = Math.min(e.endedAt.getTime(), end.getTime());
      totalMs += Math.max(0, to - from);
      // "Mantener" suma a la actividad anterior: no abre un grupo propio.
      if (!e.clientId && !(e.kind === 'idle' && e.idleResolution === 'keep')) {
        unclassified.add(e.processId ?? 'sin-proceso');
      }
    }
    const manualSeconds = manual.reduce((s, b) => s + (b.adjustedSeconds ?? b.measuredSeconds), 0);

    return {
      date: day,
      total_seconds: Math.round(totalMs / 1000) + manualSeconds,
      unclassified_blocks: unclassified.size,
    };
  }
}
