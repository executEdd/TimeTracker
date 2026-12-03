// Aplica las reglas con el catálogo de la base: a una ventana suelta (preview del agente) o a los
// eventos recién recibidos (ingest).
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { classifyClient, classifyProcess } from './classify';
import { byTemporal, isCommunication, TEMPORAL_WINDOW_MS } from './rules/temporal.rule';
import type { ClientHints, ProcessHints, WindowInput } from './types';

@Injectable()
export class ClassificationService {
  constructor(private readonly prisma: PrismaService) {}

  private async hints(): Promise<{ clients: ClientHints[]; processes: ProcessHints[] }> {
    const [clients, processes] = await Promise.all([
      this.prisma.client.findMany({ where: { status: 'ACTIVE' } }),
      this.prisma.process.findMany({ where: { active: true } }),
    ]);
    return { clients, processes };
  }

  /** Lo que se detecta ahora en una ventana, sin guardar nada. */
  async preview(window: WindowInput) {
    const { clients, processes } = await this.hints();
    const client = classifyClient(window, clients);
    const process = classifyProcess(window, processes);
    return {
      client: client && { id: client.client.id, name: client.client.name },
      process: process && {
        id: process.id,
        code: process.code,
        name: process.name,
        color: process.color,
      },
      classified_by: client?.by ?? 'NONE',
    };
  }

  /**
   * Clasifica los eventos de ventana de `userId` que aún no tienen cliente ni proceso. Los
   * externos, manuales e inactivos ya traen lo que eligió el usuario.
   */
  async classifyEvents(userId: string, eventIds: string[]): Promise<void> {
    if (eventIds.length === 0) return;
    const events = await this.prisma.event.findMany({
      where: { id: { in: eventIds }, userId, kind: 'window', classifiedBy: 'NONE' },
    });
    if (events.length === 0) return;
    const { clients, processes } = await this.hints();

    const pendingTemporal: typeof events = [];
    for (const e of events) {
      const window: WindowInput = {
        process_name: e.processName ?? '',
        window_title: e.windowTitle,
        file_path: e.filePath,
        url: e.url,
        tab_title: e.tabTitle,
      };
      const client = classifyClient(window, clients);
      const process = classifyProcess(window, processes);
      if (client || process) {
        await this.prisma.event.update({
          where: { id: e.id },
          data: {
            clientId: client?.client.id ?? null,
            processId: process?.id ?? null,
            classifiedBy: client?.by ?? 'NONE',
          },
        });
        e.clientId = client?.client.id ?? null;
      }
      if (!client && isCommunication(window)) pendingTemporal.push(e);
    }

    // Regla 4: mensajería y correo heredan el cliente del vecino más cercano (±5 min).
    for (const e of pendingTemporal) {
      const neighbors = await this.prisma.event.findMany({
        where: {
          userId,
          id: { not: e.id },
          clientId: { not: null },
          startedAt: { lte: new Date(e.endedAt.getTime() + TEMPORAL_WINDOW_MS) },
          endedAt: { gte: new Date(e.startedAt.getTime() - TEMPORAL_WINDOW_MS) },
        },
        select: { startedAt: true, endedAt: true, clientId: true },
      });
      const clientId = byTemporal(e, neighbors);
      if (clientId) {
        await this.prisma.event.update({
          where: { id: e.id },
          data: { clientId, classifiedBy: 'TEMPORAL' },
        });
      }
    }
  }
}
