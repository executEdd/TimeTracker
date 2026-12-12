// Las cuatro funciones de IA de la web (decisión 010). La IA solo sugiere: nada de lo que
// responde se guarda sin que el usuario lo acepte en la web.
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import {
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import type { AuthUser } from '../auth/roles';
import { canSeeAll } from '../blocks/blocks.service';
import { localToday } from '../common/local-day';
import { PrismaService } from '../common/prisma.service';
import { canSeeProfitability } from '../reports/compute';
import { ReportsService, range } from '../reports/reports.service';
import { AiClient } from './ai.client';
import { AiConfigService } from './ai-config.service';
import {
  ASK_SYSTEM,
  activityLines,
  askContext,
  type CatalogClient,
  type CatalogProcess,
  DESCRIBE_SYSTEM,
  descriptionPrompt,
  descriptionSchema,
  EXPLAIN_SYSTEM,
  explanationData,
  inHours,
  noteOf,
  parseSuggestion,
  SUGGEST_SYSTEM,
  suggestionPrompt,
  suggestionSchema,
} from './prompts';
import type { Turn } from './providers';

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

/** Cuántos turnos anteriores de la conversación se mandan con cada pregunta. */
const MAX_HISTORY = 8;

const GROUPS = { cliente: 'client', actividad: 'process', contador: 'user' } as const;

@Injectable()
export class AiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiClient,
    private readonly config: AiConfigService,
    private readonly reports: ReportsService,
  ) {}

  status(user: AuthUser) {
    return this.config.status(user);
  }

  /** El bloque con sus eventos, si el usuario puede verlo. */
  private async block(user: AuthUser, id: string) {
    const block = await this.prisma.block.findUnique({
      where: { id },
      include: {
        client: { select: { name: true } },
        process: { select: { name: true } },
        events: { orderBy: { startedAt: 'asc' } },
      },
    });
    if (!block) throw new NotFoundException('Bloque inexistente');
    if (!canSeeAll(user) && block.userId !== user.sub) {
      throw new ForbiddenException('Ese bloque es de otro usuario');
    }
    const lines = activityLines(block.events);
    if (lines.length === 0) {
      throw new UnprocessableEntityException('Este bloque no tiene actividad que analizar');
    }
    return { block, lines };
  }

  private async catalog(): Promise<{ clients: CatalogClient[]; processes: CatalogProcess[] }> {
    const [clients, processes] = await Promise.all([
      this.prisma.client.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, aliases: true, aspelCompanies: true },
      }),
      this.prisma.process.findMany({
        where: { active: true },
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true, keywords: true },
      }),
    ]);
    return { clients, processes };
  }

  /** 1 · Cliente y actividad que sugiere para un bloque. */
  async suggest(user: AuthUser, id: string) {
    const [{ lines }, { clients, processes }] = await Promise.all([
      this.block(user, id),
      this.catalog(),
    ]);
    const output = await this.config.use(user, (target) =>
      this.ai.json(
        'sugerencia',
        suggestionSchema,
        {
          system: SUGGEST_SYSTEM,
          prompt: suggestionPrompt(lines, clients, processes),
          maxTokens: 2048,
          effort: 'low',
        },
        target,
      ),
    );
    return parseSuggestion(output, clients, processes);
  }

  /** 3 · Nota corta de lo que se hizo en un bloque. */
  async describe(user: AuthUser, id: string) {
    const { block, lines } = await this.block(user, id);
    const output = await this.config.use(user, (target) =>
      this.ai.json(
        'descripción',
        descriptionSchema,
        {
          system: DESCRIBE_SYSTEM,
          prompt: descriptionPrompt(lines, block.client?.name ?? null, block.process?.name ?? null),
          maxTokens: 2048,
          effort: 'low',
        },
        target,
      ),
    );
    return { description: noteOf(output) };
  }

  /** 2 · Por qué un cliente (o el periodo) deja ganancia o pérdida. Solo administración. */
  async explain(user: AuthUser, from: string, to: string, clientId?: string) {
    if (user.role !== 'ADMIN' && user.role !== 'SUPERUSER') {
      throw new ForbiddenException('Solo administración');
    }
    const [blocks, { rates, costs }] = await Promise.all([
      this.reports.confirmed(user, from, to),
      this.reports.ratesAndCosts(user),
    ]);
    if (blocks.length === 0) {
      throw new UnprocessableEntityException('No hay bloques confirmados en el periodo');
    }
    const data = explanationData(blocks, rates, costs, from, to, clientId);
    if (!data)
      throw new NotFoundException('Ese cliente no tiene bloques confirmados en el periodo');
    const explanation = await this.config.use(user, (target) =>
      this.ai.text(
        'explicación de rentabilidad',
        {
          system: EXPLAIN_SYSTEM,
          prompt: JSON.stringify(data),
          maxTokens: 4096,
          effort: 'medium',
        },
        target,
      ),
    );
    return { explanation };
  }

  /** 4 · Respuesta a una pregunta sobre los reportes, con los permisos de quien pregunta. */
  async ask(user: AuthUser, question: string, history: ChatTurn[] = []) {
    // Con el nombre, Conti distingue a quien pregunta de la persona por la que pregunta.
    const me = await this.prisma.user.findUnique({
      where: { id: user.sub },
      select: { name: true },
    });
    const context = askContext(localToday(), user.role, me?.name ?? user.email);
    const messages: Turn[] = [
      ...history.slice(-MAX_HISTORY).map((t) => ({ role: t.role, content: t.content })),
      { role: 'user' as const, content: `${context}\n\nPregunta: ${question.trim()}` },
    ];
    // Una conversación empieza con el usuario: si el recorte dejó primero una respuesta, se quita.
    while (messages[0]?.role === 'assistant') messages.shift();
    const answer = await this.config.use(user, (target) =>
      this.ai.withTools(
        'pregunta',
        {
          system: ASK_SYSTEM,
          messages,
          tools: this.reportTools(user),
          maxTokens: 4096,
          effort: 'medium',
        },
        target,
      ),
    );
    return { answer };
  }

  /** Las herramientas de la pregunta: los mismos reportes de la web, con el rol de quien pregunta. */
  private reportTools(user: AuthUser) {
    const period = {
      desde: z.string().describe('Fecha inicial, AAAA-MM-DD'),
      hasta: z.string().describe('Fecha final, AAAA-MM-DD'),
    };
    // Un error (rango mal escrito, falta de permiso) vuelve a la IA como texto para que lo corrija.
    const run = async (read: () => Promise<unknown>) => {
      try {
        return JSON.stringify(inHours(await read()));
      } catch (e) {
        if (e instanceof HttpException) return `Error: ${e.message}`;
        throw e;
      }
    };
    const tools = [
      betaZodTool({
        name: 'horas',
        description:
          'Horas confirmadas en un periodo, agrupadas por cliente, por actividad o por contador.',
        inputSchema: z.object({
          ...period,
          agrupar_por: z.enum(['cliente', 'actividad', 'contador']),
        }),
        run: (i) =>
          run(() => {
            const { from, to } = range(i.desde, i.hasta);
            return this.reports.hours(user, from, to, GROUPS[i.agrupar_por]);
          }),
      }),
      betaZodTool({
        name: 'actividad_top',
        description:
          'Actividades con más horas en un periodo y cuánto aportó cada contador a cada una.',
        inputSchema: z.object(period),
        run: (i) =>
          run(() => {
            const { from, to } = range(i.desde, i.hasta);
            return this.reports.topActivities(user, from, to);
          }),
      }),
      betaZodTool({
        name: 'reprocesos',
        description:
          'Reprocesos por cliente en un periodo: cuántos causó el cliente y cuántos el despacho.',
        inputSchema: z.object(period),
        run: (i) =>
          run(() => {
            const { from, to } = range(i.desde, i.hasta);
            return this.reports.rework(user, from, to);
          }),
      }),
      betaZodTool({
        name: 'tiempo_no_registrado',
        description:
          'Por contador, horas registradas contra la jornada en los días hábiles de un periodo (máximo tres meses).',
        inputSchema: z.object(period),
        run: (i) =>
          run(() => {
            const { from, to } = range(i.desde, i.hasta);
            return this.reports.unregistered(user, from, to);
          }),
      }),
    ];
    if (!canSeeProfitability(user)) return tools;
    return [
      ...tools,
      betaZodTool({
        name: 'rentabilidad',
        description:
          'Rentabilidad por cliente en un periodo: horas, costo, ingreso y margen en pesos.',
        inputSchema: z.object(period),
        run: (i) =>
          run(() => {
            const { from, to } = range(i.desde, i.hasta);
            return this.reports.profitability(user, from, to);
          }),
      }),
    ];
  }
}
