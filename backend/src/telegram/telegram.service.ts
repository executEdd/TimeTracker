// Lo que hace el bot, sin depender de Telegram: vincular un chat con un usuario, registrar una
// actividad a partir de una frase y deshacerla. telegram.bot.ts solo conecta esto con grammY.
import { createHash, randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { TIME_ZONE } from '../common/local-day';
import { PrismaService } from '../common/prisma.service';
import { ConsolidationService } from '../consolidation/consolidation.service';
import { IngestService } from '../ingest/ingest.service';
import { parseTime } from './time-parse';

const LINK_CODE_TTL_MS = 10 * 60_000;
/** Sin 0/O ni 1/I/L, para que el código se copie sin errores. */
const LINK_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type RecordResult =
  | { kind: 'not-linked' }
  | { kind: 'need-time' }
  | { kind: 'invalid-time'; reason: 'futuro' | 'invalida' }
  | {
      kind: 'recorded';
      eventId: string;
      client: string | null;
      process: string | null;
      start: Date;
      end: Date;
    };

export type UndoResult = 'undone' | 'not-found' | 'locked';

/** UUID estable a partir de un texto: el mismo mensaje de Telegram da el mismo event_id. */
export function stableUuid(key: string): string {
  const h = createHash('sha256').update(key).digest('hex');
  const variant = ((Number.parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** HH:MM en la hora local del despacho. */
export const localTime = (d: Date) =>
  new Intl.DateTimeFormat('es-MX', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(d);

@Injectable()
export class TelegramService {
  /** Frase sin hora que espera la respuesta a "¿De qué hora a qué hora?", por chat. */
  private readonly pending = new Map<string, string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ingest: IngestService,
    private readonly consolidation: ConsolidationService,
  ) {}

  /** Código de un solo uso que el usuario manda al bot con /vincular. */
  async createLinkCode(userId: string, now = new Date()) {
    const code = Array.from(
      { length: 6 },
      () => LINK_ALPHABET[randomInt(LINK_ALPHABET.length)],
    ).join('');
    const expiresAt = new Date(now.getTime() + LINK_CODE_TTL_MS);
    await this.prisma.user.update({
      where: { id: userId },
      data: { telegramLinkCode: code, telegramLinkExpiresAt: expiresAt },
    });
    return { code, expires_at: expiresAt.toISOString() };
  }

  /** Vincula el chat con el usuario del código. Devuelve su nombre, o null si el código no sirve. */
  async link(chatId: string, code: string, now = new Date()): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { telegramLinkCode: code.trim().toUpperCase() },
    });
    if (!user?.active || !user.telegramLinkExpiresAt || user.telegramLinkExpiresAt < now) {
      return null;
    }
    await this.prisma.$transaction([
      // Un chat solo puede estar vinculado a un usuario.
      this.prisma.user.updateMany({
        where: { telegramChatId: chatId, id: { not: user.id } },
        data: { telegramChatId: null },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { telegramChatId: chatId, telegramLinkCode: null, telegramLinkExpiresAt: null },
      }),
    ]);
    return user.name;
  }

  private userOf(chatId: string) {
    return this.prisma.user.findFirst({ where: { telegramChatId: chatId, active: true } });
  }

  /**
   * Registra una actividad manual a partir de una frase ("Reunión con BS de 4 a 5"). `messageKey`
   * identifica el mensaje: si Telegram lo entrega dos veces, no se duplica.
   */
  async record(
    chatId: string,
    messageKey: string,
    text: string,
    now = new Date(),
  ): Promise<RecordResult> {
    const user = await this.userOf(chatId);
    if (!user) return { kind: 'not-linked' };

    // Si la frase anterior no traía hora, esta respuesta la completa.
    const previous = this.pending.get(chatId);
    const note = previous ? `${previous} ${text}` : text;
    const time = parseTime(note, now);
    if (!time.ok) {
      if (time.reason === 'sin-hora') {
        this.pending.set(chatId, note);
        return { kind: 'need-time' };
      }
      this.pending.delete(chatId);
      return { kind: 'invalid-time', reason: time.reason };
    }
    this.pending.delete(chatId);

    const eventId = stableUuid(`telegram:${chatId}:${messageKey}`);
    await this.ingest.ingest(user.id, [
      {
        event_id: eventId,
        kind: 'manual',
        started_at: time.start.toISOString(),
        ended_at: time.end.toISOString(),
        note,
      },
    ]);
    const event = await this.prisma.event.findUniqueOrThrow({
      where: { id: eventId },
      include: { client: true, process: true },
    });
    return {
      kind: 'recorded',
      eventId,
      client: event.client?.name ?? null,
      process: event.process?.name ?? null,
      start: event.startedAt,
      end: event.endedAt,
    };
  }

  /**
   * Borra una actividad registrada por el bot. Si su bloque ya se confirmó o se editó en la
   * revisión, no se toca: se corrige ahí.
   */
  async undo(chatId: string, eventId: string): Promise<UndoResult> {
    const user = await this.userOf(chatId);
    if (!user) return 'not-found';
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, userId: user.id, kind: 'manual' },
      include: { block: true },
    });
    if (!event) return 'not-found';
    if (event.block && (event.block.origin !== 'AUTO' || event.block.status !== 'PENDING')) {
      return 'locked';
    }
    await this.prisma.event.delete({ where: { id: event.id } });
    await this.consolidation.consolidate(user.id, this.consolidation.daysOf([event.startedAt]));
    return 'undone';
  }
}
