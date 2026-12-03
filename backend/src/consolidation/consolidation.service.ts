// Rehace los bloques automáticos de un usuario en los días que tocaron sus eventos nuevos.
// Los bloques confirmados, ajustados o manuales no se recalculan: sus eventos se quedan donde
// están, y un evento tardío abre un bloque pendiente nuevo (spec §4).
import { Injectable } from '@nestjs/common';
import { localDayRange, localToday } from '../common/local-day';
import { PrismaService } from '../common/prisma.service';
import { groupEvents } from './group';

@Injectable()
export class ConsolidationService {
  constructor(private readonly prisma: PrismaService) {}

  /** Días locales (AAAA-MM-DD) en que empiezan estos eventos. */
  daysOf(startedAt: Date[]): string[] {
    return [...new Set(startedAt.map((d) => localToday(d)))];
  }

  async consolidate(userId: string, days: string[]): Promise<void> {
    for (const day of days) await this.consolidateDay(userId, day);
  }

  private async consolidateDay(userId: string, day: string): Promise<void> {
    const { start, end } = localDayRange(day);
    const date = new Date(`${day}T00:00:00Z`);

    await this.prisma.$transaction(async (tx) => {
      // Los automáticos pendientes se rehacen desde cero.
      await tx.block.deleteMany({ where: { userId, date, origin: 'AUTO', status: 'PENDING' } });

      // Eventos del día que no pertenecen a un bloque que se conserva (al borrar un bloque, su
      // blockId queda en null).
      const events = await tx.event.findMany({
        where: { userId, blockId: null, startedAt: { gte: start, lt: end } },
      });

      for (const group of groupEvents(events)) {
        if (group.seconds === 0) continue;
        const block = await tx.block.create({
          data: {
            userId,
            date,
            clientId: group.clientId,
            processId: group.processId,
            measuredSeconds: group.seconds,
            tools: group.tools,
          },
        });
        await tx.event.updateMany({
          where: { id: { in: group.eventIds } },
          data: { blockId: block.id },
        });
      }
    });
  }
}
