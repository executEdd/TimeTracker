// Guarda eventos de un usuario, los clasifica y rehace sus bloques. Idempotente por event_id: lo
// usan POST /ingest/events y cualquier otro canal que registre actividad (por ejemplo, un bot).
import { Injectable } from '@nestjs/common';
import { ClassificationService } from '../classification/classification.service';
import { PrismaService } from '../common/prisma.service';
import { ConsolidationService } from '../consolidation/consolidation.service';
import type { Prisma } from '../generated/prisma/client';

/** Un evento ya validado contra shared/events.schema.json. */
export type ActivityEvent = {
  event_id: string;
  kind: 'window' | 'idle' | 'external' | 'manual';
  started_at: string;
  ended_at: string;
  window?: {
    process_name: string;
    window_title?: string;
    file_path?: string;
    url?: string;
    tab_title?: string;
  };
  external_type?: 'call' | 'meeting' | 'authority' | 'out_of_office';
  idle_resolution?: 'discard' | 'keep' | 'reassign';
  note?: string;
  client_id?: string;
  process_id?: string;
};

@Injectable()
export class IngestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly classification: ClassificationService,
    private readonly consolidation: ConsolidationService,
  ) {}

  async ingest(userId: string, events: ActivityEvent[]) {
    // Un cliente o proceso que ya no existe se descarta en lugar de tumbar el lote.
    const [clients, processes] = await Promise.all([
      this.prisma.client.findMany({
        where: { id: { in: events.flatMap((e) => e.client_id ?? []) } },
        select: { id: true },
      }),
      this.prisma.process.findMany({
        where: { id: { in: events.flatMap((e) => e.process_id ?? []) } },
        select: { id: true },
      }),
    ]);
    const clientIds = new Set(clients.map((c) => c.id));
    const processIds = new Set(processes.map((p) => p.id));

    const data: Prisma.EventCreateManyInput[] = events.map((e) => {
      const clientId = e.client_id && clientIds.has(e.client_id) ? e.client_id : null;
      return {
        id: e.event_id,
        userId,
        kind: e.kind,
        startedAt: new Date(e.started_at),
        endedAt: new Date(e.ended_at),
        processName: e.window?.process_name,
        windowTitle: e.window?.window_title,
        filePath: e.window?.file_path,
        url: e.window?.url,
        tabTitle: e.window?.tab_title,
        externalType: e.external_type,
        idleResolution: e.idle_resolution,
        note: e.note,
        clientId,
        processId: e.process_id && processIds.has(e.process_id) ? e.process_id : null,
        classifiedBy: clientId ? 'USER' : 'NONE',
      };
    });

    const { count } = await this.prisma.event.createMany({ data, skipDuplicates: true });
    // Los ya clasificados se saltan, así que reenviar un lote no cambia nada.
    await this.classification.classifyEvents(
      userId,
      events.map((e) => e.event_id),
    );
    // También si todos eran repetidos: el envío anterior pudo fallar después de guardarlos y antes
    // de armar sus bloques. Rehacer un día completo da el mismo resultado.
    await this.consolidation.consolidate(
      userId,
      this.consolidation.daysOf(events.map((e) => new Date(e.started_at))),
    );
    return { accepted: count, duplicates: events.length - count };
  }
}
