// Rehace los bloques automáticos de un usuario en los días que tocaron sus eventos nuevos.
// Los bloques confirmados, ajustados o manuales no se recalculan, ni los automáticos que el
// contador ya marcó como reproceso o les puso una nota: sus eventos se quedan donde están, y un
// evento tardío abre un bloque pendiente nuevo (spec §4).
import { Injectable } from '@nestjs/common';
import { localDayRange, localToday } from '../common/local-day';
import { PrismaService } from '../common/prisma.service';
import { groupEvents } from './group';
import { matchBlocks } from './reuse';
import { untouchedAutoBlocks } from './untouched';

/** Con la base remota, una transacción puede esperar a otra del mismo día antes de empezar. */
const TRANSACTION = { maxWait: 10_000, timeout: 20_000 };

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
      // Un día a la vez por usuario: si el agente reenvía un lote mientras el anterior sigue en
      // proceso, las dos transacciones agruparían los mismos eventos y el tiempo contaría doble.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${userId}|${day}`}, 0))`;

      // Los automáticos pendientes que nadie tocó se rehacen. Un reproceso o una nota no cambian
      // el origen (no son tiempo ajustado), pero se perderían al rehacer el bloque.
      const existing = await tx.block.findMany({
        where: untouchedAutoBlocks(userId, date),
        select: { id: true, clientId: true, processId: true },
      });
      // Sus eventos se sueltan para agruparlos de nuevo junto con los recién llegados.
      if (existing.length > 0) {
        await tx.event.updateMany({
          where: { blockId: { in: existing.map((b) => b.id) } },
          data: { blockId: null },
        });
      }

      // Eventos del día que no pertenecen a un bloque que se conserva.
      const events = await tx.event.findMany({
        where: { userId, blockId: null, startedAt: { gte: start, lt: end } },
      });

      // Los que siguen en un bloque conservado no se reagrupan, pero son la actividad anterior de
      // un tiempo inactivo que se mantiene.
      const kept = await tx.event.findMany({
        where: { userId, blockId: { not: null }, startedAt: { gte: start, lt: end } },
      });

      // Cada grupo se queda con el bloque de su mismo cliente y proceso (el id no cambia); los
      // bloques que se quedan sin grupo se borran.
      const groups = groupEvents(events, kept).filter((g) => g.seconds > 0);
      const { matched, stale } = matchBlocks(existing, groups);
      if (stale.length > 0) await tx.block.deleteMany({ where: { id: { in: stale } } });

      for (const { group, blockId } of matched) {
        const data = { measuredSeconds: group.seconds, tools: group.tools };
        const block = blockId
          ? await tx.block.update({ where: { id: blockId }, data, select: { id: true } })
          : await tx.block.create({
              data: { userId, date, clientId: group.clientId, processId: group.processId, ...data },
              select: { id: true },
            });
        await tx.event.updateMany({
          where: { id: { in: group.eventIds } },
          data: { blockId: block.id },
        });
      }
    }, TRANSACTION);
  }
}
