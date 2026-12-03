// POST /ingest/events: guarda los eventos del agente. Idempotente: un event_id repetido se ignora.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { AgentTokenGuard } from '../auth/agent-token.guard';
import type { AuthUser } from '../auth/roles';
import { ClassificationService } from '../classification/classification.service';
import { PrismaService } from '../common/prisma.service';
import { ConsolidationService } from '../consolidation/consolidation.service';
import type { Prisma } from '../generated/prisma/client';

type ActivityEvent = {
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

type IngestBatch = { batch_id: string; events: ActivityEvent[] };

/** Busca shared/ subiendo desde este archivo: funciona igual con ts-jest que con dist/. */
function sharedDir(): string {
  let dir = __dirname;
  while (!existsSync(join(dir, 'shared', 'events.schema.json'))) {
    const parent = dirname(dir);
    if (parent === dir) throw new Error('No se encontró shared/events.schema.json');
    dir = parent;
  }
  return join(dir, 'shared');
}

const ajv = new Ajv2020({ allErrors: true });
addFormats(ajv);
ajv.addSchema(JSON.parse(readFileSync(join(sharedDir(), 'events.schema.json'), 'utf8')));
const validateBatch = ajv.compile<IngestBatch>({
  type: 'object',
  required: ['batch_id', 'events'],
  properties: {
    batch_id: { type: 'string', format: 'uuid' },
    events: { type: 'array', items: { $ref: 'events.schema.json' } },
  },
});

@Controller('ingest')
export class IngestController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly classification: ClassificationService,
    private readonly consolidation: ConsolidationService,
  ) {}

  @Post('events')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(AgentTokenGuard)
  async ingest(@Body() body: unknown, @Req() req: { user: AuthUser }) {
    if (!validateBatch(body)) {
      throw new BadRequestException({ message: 'Lote inválido', errors: validateBatch.errors });
    }
    const { events } = body;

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
        userId: req.user.sub,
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
      req.user.sub,
      events.map((e) => e.event_id),
    );
    if (count > 0) {
      await this.consolidation.consolidate(
        req.user.sub,
        this.consolidation.daysOf(events.map((e) => new Date(e.started_at))),
      );
    }
    return { accepted: count, duplicates: events.length - count };
  }
}
