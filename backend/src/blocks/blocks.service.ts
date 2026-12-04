// Conciliación (spec §6): el usuario revisa sus bloques, los ajusta, une, divide, descarta y
// confirma. Cada quien toca solo lo suyo; SUPERVISOR o superior además ve el día de los demás.
//
// Cambiar el cliente, el proceso o el tiempo de un bloque automático lo pasa a ADJUSTED. Marcar
// reproceso o poner una nota no cambia su origen, pero la consolidación tampoco lo rehace (ver
// untouchedAutoBlocks): nada de lo que hizo el usuario se pierde cuando llegan eventos nuevos.
// Un bloque confirmado o descartado ya no se modifica.
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../auth/roles';
import { PrismaService } from '../common/prisma.service';
import type { BlockOrigin, Prisma } from '../generated/prisma/client';
import { type BlockWithNames, blockInclude, effectiveSeconds, toBlockDto } from './block.dto';

export const canSeeAll = (user: AuthUser) => user.role !== 'OPERATOR';

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const dateOf = (s: string) => new Date(`${s}T00:00:00Z`);

// Dos eventos del mismo bloque separados por menos de esto son un solo tramo de la línea por hora.
const TIMELINE_GAP_MS = 60_000;
// RFC 3339 en UTC terminado en Z, sin milisegundos si son cero (como los eventos del agente).
const utc = (d: Date) => d.toISOString().replace('.000Z', 'Z');

export type BlockPatch = {
  client_id?: string;
  process_id?: string;
  adjusted_seconds?: number;
  adjust_reason?: string;
  is_rework?: boolean;
  rework_cause?: 'CLIENT' | 'FIRM' | null;
  notes?: string | null;
};

@Injectable()
export class BlocksService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthUser, date: string, userId?: string) {
    if (!isDate(date)) throw new BadRequestException('date debe ser AAAA-MM-DD');
    const owner = canSeeAll(user) ? userId : user.sub;
    const blocks = await this.prisma.block.findMany({
      where: { date: dateOf(date), ...(owner ? { userId: owner } : {}) },
      include: blockInclude,
      orderBy: [{ status: 'asc' }, { measuredSeconds: 'desc' }],
    });
    return blocks.map(toBlockDto);
  }

  /** Usuarios activos cuyo día se puede ver en la revisión: solo id y nombre. */
  async reviewUsers() {
    return this.prisma.user.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Tramos con hora del día (línea de la jornada por hora): los eventos seguidos de un mismo
   * bloque, con menos de TIMELINE_GAP_MS entre ellos, forman un tramo. Sin descartados.
   */
  async timeline(user: AuthUser, date: string, userId?: string) {
    if (!isDate(date)) throw new BadRequestException('date debe ser AAAA-MM-DD');
    const owner = canSeeAll(user) ? userId : user.sub;
    const events = await this.prisma.event.findMany({
      where: {
        block: {
          date: dateOf(date),
          status: { not: 'DISCARDED' },
          ...(owner ? { userId: owner } : {}),
        },
      },
      select: { blockId: true, startedAt: true, endedAt: true },
      orderBy: { startedAt: 'asc' },
    });
    const spans: { block_id: string; started_at: Date; ended_at: Date }[] = [];
    for (const e of events) {
      if (!e.blockId) continue;
      const last = spans.at(-1);
      if (
        last?.block_id === e.blockId &&
        e.startedAt.getTime() - last.ended_at.getTime() < TIMELINE_GAP_MS
      ) {
        if (e.endedAt > last.ended_at) last.ended_at = e.endedAt;
      } else {
        spans.push({ block_id: e.blockId, started_at: e.startedAt, ended_at: e.endedAt });
      }
    }
    return spans.map((s) => ({
      block_id: s.block_id,
      started_at: utc(s.started_at),
      ended_at: utc(s.ended_at),
    }));
  }

  /** El bloque, si el usuario puede verlo. */
  private async find(user: AuthUser, id: string): Promise<BlockWithNames> {
    const block = await this.prisma.block.findUnique({ where: { id }, include: blockInclude });
    if (!block) throw new NotFoundException('Bloque inexistente');
    if (!canSeeAll(user) && block.userId !== user.sub) {
      throw new ForbiddenException('Ese bloque es de otro usuario');
    }
    return block;
  }

  /** El bloque, si además se puede modificar: es del usuario y sigue pendiente. */
  private async findEditable(user: AuthUser, id: string): Promise<BlockWithNames> {
    const block = await this.find(user, id);
    if (block.userId !== user.sub) {
      throw new ForbiddenException('El día de otro usuario solo se puede ver');
    }
    if (block.status !== 'PENDING') {
      throw new ConflictException('Un bloque confirmado o descartado ya no se modifica');
    }
    return block;
  }

  private async assertCatalog(clientId?: string | null, processId?: string | null) {
    const [client, process] = await Promise.all([
      clientId ? this.prisma.client.findUnique({ where: { id: clientId } }) : true,
      processId ? this.prisma.process.findUnique({ where: { id: processId } }) : true,
    ]);
    if (!client || !process) throw new BadRequestException('Cliente o proceso inexistente');
  }

  async events(user: AuthUser, id: string) {
    await this.find(user, id);
    const events = await this.prisma.event.findMany({
      where: { blockId: id },
      orderBy: { startedAt: 'asc' },
    });
    // Mismo formato que el contrato del evento (shared/events.schema.json).
    return events.map((e) => {
      const window = e.processName
        ? {
            process_name: e.processName,
            ...(e.windowTitle ? { window_title: e.windowTitle } : {}),
            ...(e.filePath ? { file_path: e.filePath } : {}),
            ...(e.url ? { url: e.url } : {}),
            ...(e.tabTitle ? { tab_title: e.tabTitle } : {}),
          }
        : undefined;
      return {
        event_id: e.id,
        kind: e.kind,
        started_at: e.startedAt.toISOString().replace('.000Z', 'Z'),
        ended_at: e.endedAt.toISOString().replace('.000Z', 'Z'),
        ...(window ? { window } : {}),
        ...(e.externalType ? { external_type: e.externalType } : {}),
        ...(e.idleResolution ? { idle_resolution: e.idleResolution } : {}),
        ...(e.note ? { note: e.note } : {}),
        ...(e.clientId ? { client_id: e.clientId } : {}),
        ...(e.processId ? { process_id: e.processId } : {}),
      };
    });
  }

  async createManual(
    user: AuthUser,
    input: { client_id: string; process_id: string; date: string; seconds: number; notes?: string },
  ) {
    if (!isDate(input.date)) throw new BadRequestException('date debe ser AAAA-MM-DD');
    await this.assertCatalog(input.client_id, input.process_id);
    const block = await this.prisma.block.create({
      data: {
        userId: user.sub,
        date: dateOf(input.date),
        clientId: input.client_id,
        processId: input.process_id,
        measuredSeconds: input.seconds,
        origin: 'MANUAL',
        notes: input.notes?.trim() || null,
      },
      include: blockInclude,
    });
    return toBlockDto(block);
  }

  async update(user: AuthUser, id: string, patch: BlockPatch) {
    const block = await this.findEditable(user, id);
    await this.assertCatalog(patch.client_id, patch.process_id);

    const changesTime = patch.adjusted_seconds !== undefined;
    if (changesTime && !patch.adjust_reason?.trim()) {
      throw new BadRequestException('Cambiar el tiempo exige un motivo (adjust_reason)');
    }
    if (patch.is_rework === true && !patch.rework_cause && !block.reworkCause) {
      throw new BadRequestException('Un reproceso exige su causa (rework_cause)');
    }
    const reclassifies =
      (patch.client_id !== undefined && patch.client_id !== block.clientId) ||
      (patch.process_id !== undefined && patch.process_id !== block.processId);

    const data: Prisma.BlockUncheckedUpdateInput = {
      ...(patch.client_id !== undefined ? { clientId: patch.client_id } : {}),
      ...(patch.process_id !== undefined ? { processId: patch.process_id } : {}),
      ...(changesTime
        ? { adjustedSeconds: patch.adjusted_seconds, adjustReason: patch.adjust_reason?.trim() }
        : {}),
      ...(patch.is_rework !== undefined ? { isRework: patch.is_rework } : {}),
      ...(patch.is_rework === false
        ? { reworkCause: null }
        : patch.rework_cause !== undefined
          ? { reworkCause: patch.rework_cause }
          : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
      ...((changesTime || reclassifies) && block.origin === 'AUTO'
        ? { origin: 'ADJUSTED' as BlockOrigin }
        : {}),
    };

    const updated = await this.prisma.$transaction(async (tx) => {
      // Sus eventos quedan clasificados como lo eligió el usuario.
      if (reclassifies) {
        await tx.event.updateMany({
          where: { blockId: id },
          data: {
            ...(patch.client_id !== undefined ? { clientId: patch.client_id } : {}),
            ...(patch.process_id !== undefined ? { processId: patch.process_id } : {}),
            classifiedBy: 'USER',
          },
        });
      }
      return tx.block.update({ where: { id }, data, include: blockInclude });
    });
    return toBlockDto(updated);
  }

  /** Confirma unos bloques o todos los pendientes de un día, del usuario del token. */
  async confirm(user: AuthUser, input: { ids?: string[]; date?: string }) {
    let where: Prisma.BlockWhereInput;
    if (input.ids?.length) {
      for (const id of input.ids) await this.findEditable(user, id);
      where = { id: { in: input.ids } };
    } else if (input.date && isDate(input.date)) {
      where = { userId: user.sub, date: dateOf(input.date), status: 'PENDING' };
    } else {
      throw new BadRequestException('Manda ids o date (AAAA-MM-DD)');
    }
    const blocks = await this.prisma.block.findMany({ where, select: { id: true } });
    const ids = blocks.map((b) => b.id);
    await this.prisma.block.updateMany({
      where: { id: { in: ids } },
      data: { status: 'CONFIRMED', confirmedAt: new Date() },
    });
    const confirmed = await this.prisma.block.findMany({
      where: { id: { in: ids } },
      include: blockInclude,
    });
    return confirmed.map(toBlockDto);
  }

  /** Une bloques del mismo usuario y día en el primero: suma sus tiempos y junta sus eventos. */
  async merge(user: AuthUser, ids: string[]) {
    const unique = [...new Set(ids)];
    if (unique.length < 2) throw new BadRequestException('Elige al menos dos bloques');
    const blocks: BlockWithNames[] = [];
    for (const id of unique) blocks.push(await this.findEditable(user, id));
    const [target, ...rest] = blocks;
    if (
      rest.some((b) => b.userId !== target.userId || b.date.getTime() !== target.date.getTime())
    ) {
      throw new BadRequestException('Solo se unen bloques del mismo usuario y día');
    }

    const anyAdjusted = blocks.some((b) => b.adjustedSeconds !== null);
    const measured = blocks.reduce((s, b) => s + b.measuredSeconds, 0);
    const merged = await this.prisma.$transaction(async (tx) => {
      await tx.event.updateMany({
        where: { blockId: { in: rest.map((b) => b.id) } },
        data: {
          blockId: target.id,
          clientId: target.clientId,
          processId: target.processId,
          classifiedBy: 'USER',
        },
      });
      await tx.block.deleteMany({ where: { id: { in: rest.map((b) => b.id) } } });
      return tx.block.update({
        where: { id: target.id },
        data: {
          measuredSeconds: measured,
          adjustedSeconds: anyAdjusted ? blocks.reduce((s, b) => s + effectiveSeconds(b), 0) : null,
          adjustReason: anyAdjusted ? 'Unión de bloques' : target.adjustReason,
          tools: [...new Set(blocks.flatMap((b) => b.tools))].sort(),
          origin: blocks.every((b) => b.origin === 'MANUAL') ? 'MANUAL' : 'ADJUSTED',
          isRework: blocks.some((b) => b.isRework),
          reworkCause: blocks.find((b) => b.reworkCause)?.reworkCause ?? null,
          notes:
            blocks
              .map((b) => b.notes)
              .filter(Boolean)
              .join(' · ') || null,
        },
        include: blockInclude,
      });
    });
    return toBlockDto(merged);
  }

  /** Separa `seconds` del bloque en uno nuevo con otro cliente y proceso. El total no cambia. */
  async split(
    user: AuthUser,
    id: string,
    input: { seconds: number; client_id: string; process_id: string },
  ) {
    const block = await this.findEditable(user, id);
    await this.assertCatalog(input.client_id, input.process_id);
    const total = effectiveSeconds(block);
    if (input.seconds <= 0 || input.seconds >= total) {
      throw new BadRequestException('La parte nueva debe ser mayor que 0 y menor que el bloque');
    }
    const [original, part] = await this.prisma.$transaction([
      this.prisma.block.update({
        where: { id },
        data: {
          adjustedSeconds: total - input.seconds,
          adjustReason: 'División del bloque',
          ...(block.origin === 'AUTO' ? { origin: 'ADJUSTED' as BlockOrigin } : {}),
        },
        include: blockInclude,
      }),
      this.prisma.block.create({
        data: {
          userId: block.userId,
          date: block.date,
          clientId: input.client_id,
          processId: input.process_id,
          measuredSeconds: 0,
          adjustedSeconds: input.seconds,
          adjustReason: 'División del bloque',
          origin: block.origin === 'MANUAL' ? 'MANUAL' : 'ADJUSTED',
          tools: block.tools,
        },
        include: blockInclude,
      }),
    ]);
    return [toBlockDto(original), toBlockDto(part)];
  }

  async discard(user: AuthUser, id: string) {
    await this.findEditable(user, id);
    const block = await this.prisma.block.update({
      where: { id },
      data: { status: 'DISCARDED' },
      include: blockInclude,
    });
    return toBlockDto(block);
  }
}
