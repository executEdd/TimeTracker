// Requiere la base migrada y con el seed (pnpm prisma migrate deploy && pnpm prisma db seed).
// Prueba el bot sin Telegram: llama a TelegramService como lo hace telegram.bot.ts.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma.service';
import { TelegramService } from '../src/telegram/telegram.service';

describe('bot de Telegram', () => {
  let app: INestApplication;
  let base: string;
  let token: string;
  let prisma: PrismaService;
  let telegram: TelegramService;
  const chatId = `test-${randomUUID()}`;
  const created: string[] = [];
  // Una hora fija del 28 de noviembre (18:00 locales), para no chocar con otras pruebas.
  const now = new Date('2026-11-29T00:00:00Z');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0);
    base = await app.getUrl();
    prisma = app.get(PrismaService);
    telegram = app.get(TelegramService);
    const res = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'contador1@timetracker.test', password: 'demo123' }),
    });
    token = ((await res.json()) as { access_token: string }).access_token;
  });

  afterAll(async () => {
    await prisma.event.deleteMany({ where: { id: { in: created } } });
    await prisma.user.updateMany({
      where: { telegramChatId: chatId },
      data: { telegramChatId: null },
    });
    await app.close();
  });

  const linkCode = async () => {
    const res = await fetch(`${base}/me/telegram-link`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(201);
    return ((await res.json()) as { code: string }).code;
  };

  it('sin vincular no registra nada', async () => {
    expect(await telegram.record(chatId, '1', 'Reunión con BS de 4 a 5', now)).toEqual({
      kind: 'not-linked',
    });
  });

  it('un código inválido o vencido no vincula', async () => {
    expect(await telegram.link(chatId, 'NOEXIS')).toBeNull();
    const code = await linkCode();
    expect(await telegram.link(chatId, code, new Date(Date.now() + 11 * 60_000))).toBeNull();
  });

  it('vincula con el código, que solo sirve una vez', async () => {
    const code = await linkCode();
    expect(await telegram.link(chatId, code.toLowerCase())).toBe('Contador 1');
    expect(await telegram.link(chatId, code)).toBeNull();
  });

  it('"Reunión con BS de 4 a 5" queda como BS Ecológico · 14 en un bloque de 1:00', async () => {
    const result = await telegram.record(chatId, '2', 'Reunión con BS de 4 a 5', now);
    expect(result).toMatchObject({
      kind: 'recorded',
      client: 'BS Ecológico',
      start: new Date('2026-11-28T22:00:00Z'),
      end: new Date('2026-11-28T23:00:00Z'),
    });
    if (result.kind !== 'recorded') return;
    created.push(result.eventId);

    const event = await prisma.event.findUniqueOrThrow({
      where: { id: result.eventId },
      include: { process: true, block: true },
    });
    expect(event).toMatchObject({ kind: 'manual', classifiedBy: 'ALIAS', process: { code: 14 } });
    expect(event.block?.measuredSeconds).toBeGreaterThanOrEqual(3600);

    // Telegram puede entregar el mismo mensaje dos veces: no se duplica.
    const again = await telegram.record(chatId, '2', 'Reunión con BS de 4 a 5', now);
    expect(again).toMatchObject({ kind: 'recorded', eventId: result.eventId });
  });

  it('sin hora la pregunta, y la respuesta completa la frase', async () => {
    expect(await telegram.record(chatId, '3', 'Llamada con Planeta', now)).toEqual({
      kind: 'need-time',
    });
    const result = await telegram.record(chatId, '4', 'de 10 a 10:30', now);
    expect(result).toMatchObject({ kind: 'recorded', client: 'Planeta' });
    if (result.kind === 'recorded') created.push(result.eventId);
  });

  it('deshacer borra la actividad y rehace los bloques', async () => {
    const result = await telegram.record(chatId, '5', 'Junta con Renacido de 12 a 1', now);
    if (result.kind !== 'recorded') throw new Error(result.kind);
    created.push(result.eventId);

    expect(await telegram.undo(`otro-${chatId}`, result.eventId)).toBe('not-found');
    expect(await telegram.undo(chatId, result.eventId)).toBe('undone');
    expect(await prisma.event.findUnique({ where: { id: result.eventId } })).toBeNull();
  });
});
