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
import { type ActivityEvent, IngestService } from './ingest.service';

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
  constructor(private readonly ingestService: IngestService) {}

  @Post('events')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(AgentTokenGuard)
  async ingest(@Body() body: unknown, @Req() req: { user: AuthUser }) {
    if (!validateBatch(body)) {
      throw new BadRequestException({ message: 'Lote inválido', errors: validateBatch.errors });
    }
    return this.ingestService.ingest(req.user.sub, body.events);
  }
}
