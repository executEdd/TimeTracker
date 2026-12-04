// Aplica las reglas con el catálogo de la base: a una ventana suelta (preview del agente) o a los
// eventos recién recibidos (ingest).
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { classifyClient, classifyProcess } from './classify';
import { isCommunication, nearestNeighbor, TEMPORAL_WINDOW_MS } from './rules/temporal.rule';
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
   * Clasifica los eventos de `userId` que aún no tienen cliente: los de ventana por su ventana, y
   * los manuales y externos por su nota ("Reunión con BS"). Lo que eligió el usuario no se toca.
   */
  async classifyEvents(userId: string, eventIds: string[]): Promise<void> {
    if (eventIds.length === 0) return;
    const events = await this.prisma.event.findMany({
      where: {
        id: { in: eventIds },
        userId,
        kind: { in: ['window', 'manual', 'external'] },
        classifiedBy: 'NONE',
      },
    });
    if (events.length === 0) return;
    const { clients, processes } = await this.hints();

    const pendingTemporal: typeof events = [];
    for (const e of events) {
      const window = e.kind === 'window' ? windowOf(e) : noteOf(e);
      const client = classifyClient(window, clients);
      const process = classifyProcess(window, processes);
      if (client || process) {
        await this.prisma.event.update({
          where: { id: e.id },
          data: {
            clientId: client?.client.id ?? null,
            processId: e.processId ?? process?.id ?? null,
            classifiedBy: client?.by ?? 'NONE',
          },
        });
        e.clientId = client?.client.id ?? null;
        e.processId = e.processId ?? process?.id ?? null;
      }
      if (!client && e.kind === 'window' && isCommunication(window)) pendingTemporal.push(e);
    }

    // Los mensajes sin cliente que llegaron antes también se revisan: su vecino pudo llegar en
    // este lote. Nunca los de un bloque ya confirmado.
    const from = Math.min(...events.map((e) => e.startedAt.getTime())) - TEMPORAL_WINDOW_MS;
    const to = Math.max(...events.map((e) => e.endedAt.getTime())) + TEMPORAL_WINDOW_MS;
    const earlier = await this.prisma.event.findMany({
      where: {
        userId,
        kind: 'window',
        classifiedBy: 'NONE',
        id: { notIn: events.map((e) => e.id) },
        startedAt: { lte: new Date(to) },
        endedAt: { gte: new Date(from) },
        NOT: { block: { is: { status: 'CONFIRMED' } } },
      },
    });
    pendingTemporal.push(...earlier.filter((e) => isCommunication(windowOf(e))));

    // Regla 4: mensajería y correo heredan el cliente del vecino más cercano (±5 min), y también
    // su proceso si no tienen uno: son parte del mismo trámite (spec §4.1: la prenómina llega y la
    // nómina se envía por WhatsApp). Solo se hereda de lo que detectó una regla, no de otro
    // mensaje que a su vez heredó.
    for (const e of pendingTemporal) {
      const neighbors = await this.prisma.event.findMany({
        where: {
          userId,
          id: { not: e.id },
          clientId: { not: null },
          classifiedBy: { not: 'TEMPORAL' },
          startedAt: { lte: new Date(e.endedAt.getTime() + TEMPORAL_WINDOW_MS) },
          endedAt: { gte: new Date(e.startedAt.getTime() - TEMPORAL_WINDOW_MS) },
        },
        select: { startedAt: true, endedAt: true, clientId: true, processId: true },
      });
      const neighbor = nearestNeighbor(e, neighbors);
      if (neighbor) {
        await this.prisma.event.update({
          where: { id: e.id },
          data: {
            clientId: neighbor.clientId,
            processId: e.processId ?? neighbor.processId,
            classifiedBy: 'TEMPORAL',
          },
        });
      }
    }
  }
}

/** La ventana de un evento guardado, con los nombres del contrato. */
function windowOf(e: {
  processName: string | null;
  windowTitle: string | null;
  filePath: string | null;
  url: string | null;
  tabTitle: string | null;
}): WindowInput {
  return {
    process_name: e.processName ?? '',
    window_title: e.windowTitle,
    file_path: e.filePath,
    url: e.url,
    tab_title: e.tabTitle,
  };
}

/** La nota de un evento manual o externo, leída como si fuera el título de una ventana. */
function noteOf(e: { note: string | null }): WindowInput {
  return { process_name: '', window_title: e.note };
}
