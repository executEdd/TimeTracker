// Borrado automático del detalle de la actividad (títulos, rutas, URL y notas de los eventos) que
// pasó de los días que fija el administrador en Ajustes. No se puede deshacer. Los bloques, con sus
// horas por cliente y proceso, se conservan: de ellos salen los reportes.
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { readSettings } from '../admin/admin.controller';
import { PrismaService } from '../common/prisma.service';
import { cutoff } from './cutoff';

/** Deja que el backend termine de arrancar. */
const FIRST_RUN_MS = 60_000;
const EVERY_MS = 24 * 60 * 60_000;

@Injectable()
export class RetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RetentionService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    this.schedule(FIRST_RUN_MS);
  }

  onModuleDestroy() {
    clearTimeout(this.timer);
  }

  private schedule(delay: number) {
    this.timer = setTimeout(async () => {
      try {
        const { retention_days } = await readSettings(this.prisma);
        const deleted = await this.purge(cutoff(retention_days));
        this.logger.log(`Eventos de más de ${retention_days} días borrados: ${deleted}`);
      } catch (e) {
        // Se intenta otra vez mañana: un fallo de la base no debe tumbar el backend.
        this.logger.error('No se pudo borrar el detalle antiguo', e);
      }
      this.schedule(EVERY_MS);
    }, delay);
  }

  /** Borra los eventos que empezaron antes de `before` y devuelve cuántos eran. */
  async purge(before: Date): Promise<number> {
    const old = { startedAt: { lt: before } };
    // La marca evita que un evento atrasado haga recalcular el bloque sin los que se borran.
    const [, { count }] = await this.prisma.$transaction([
      this.prisma.block.updateMany({
        where: { events: { some: old } },
        data: { detailPurgedAt: new Date() },
      }),
      this.prisma.event.deleteMany({ where: old }),
    ]);
    await this.prisma.aiUsage.deleteMany({ where: { date: { lt: before } } });
    return count;
  }
}
