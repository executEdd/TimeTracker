// Conecta TelegramService con Telegram (grammY). Usa long polling: el backend se conecta a
// Telegram, así que el servidor no necesita IP pública ni puertos abiertos. Sin
// TELEGRAM_BOT_TOKEN, o en las pruebas, el bot no arranca.
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Bot, type Context, InlineKeyboard } from 'grammy';
import { localTime, type RecordResult, TelegramService } from './telegram.service';
import { GeminiTranscriber, type Transcriber } from './transcriber';

/** Tope para descargar el audio de Telegram. */
const TIMEOUT_MS = 30_000;

const HELP = [
  'Hola. Te ayudo a registrar actividades que no pasan por la computadora.',
  '',
  '1. En la web de TimeTracker, toca "Vincular Telegram" y mándame el código: /vincular ABC123',
  '2. Escríbeme o mándame un audio con lo que hiciste y a qué hora, por ejemplo:',
  '   "Reunión con BS de 4 a 5" o "Llamada con Planeta, media hora".',
].join('\n');

@Injectable()
export class TelegramBot implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramBot.name);
  private bot: Bot | null = null;
  private transcriber: Transcriber | null = null;

  constructor(
    private readonly service: TelegramService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    const token = this.config.get<string>('telegram.botToken');
    if (!token || process.env.NODE_ENV === 'test') return;

    const geminiKey = this.config.get<string>('gemini.apiKey');
    if (geminiKey) {
      this.transcriber = new GeminiTranscriber(
        geminiKey,
        this.config.getOrThrow<string>('gemini.model'),
      );
    }

    const bot = new Bot(token);
    bot.command(['start', 'ayuda'], (ctx) => ctx.reply(HELP));
    bot.command('vincular', async (ctx) => {
      const name = await this.service.link(String(ctx.chat.id), ctx.match);
      await ctx.reply(
        name
          ? `Listo, ${name}. Ya puedes registrar actividades aquí.`
          : 'Ese código no sirve o ya venció. Genera otro en la web.',
      );
    });
    bot.on('message:text', (ctx) => {
      if (ctx.message.text.startsWith('/')) return ctx.reply(HELP);
      return this.record(ctx, String(ctx.message.message_id), ctx.message.text);
    });
    bot.on('message:voice', async (ctx) => {
      if (!this.transcriber) {
        return ctx.reply('Por ahora no entiendo audios: escríbelo o usa el dictado del teclado.');
      }
      await ctx.replyWithChatAction('typing');
      let text: string;
      try {
        const file = await ctx.getFile();
        const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`, {
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const audio = Buffer.from(await res.arrayBuffer());
        text = await this.transcriber.transcribe(audio, ctx.message.voice.mime_type ?? 'audio/ogg');
      } catch (err) {
        this.logger.warn(`No se pudo transcribir el audio: ${(err as Error).message}`);
        return ctx.reply('No pude escuchar el audio ahora. Inténtalo de nuevo o escríbelo.');
      }
      if (!text) return ctx.reply('No te entendí. ¿Me lo escribes?');
      return this.record(ctx, String(ctx.message.message_id), text, text);
    });
    bot.callbackQuery(/^undo:(.+)$/, async (ctx) => {
      const result = await this.service.undo(String(ctx.chat?.id), ctx.match[1]);
      await ctx.answerCallbackQuery();
      await ctx.editMessageReplyMarkup();
      await ctx.reply(
        result === 'undone'
          ? 'Listo, lo borré.'
          : result === 'locked'
            ? 'Ese bloque ya se editó o confirmó en la revisión diaria: corrígelo ahí.'
            : 'No encontré esa actividad.',
      );
    });
    // Cualquier otro error: se registra y el usuario recibe una respuesta en lugar de silencio.
    bot.catch(async (err) => {
      this.logger.error(`Error en el bot de Telegram: ${err.message}`);
      await err.ctx
        .reply('Algo falló de mi lado. Inténtalo de nuevo en un momento.')
        .catch(() => {});
    });

    this.bot = bot;
    void bot.start({ onStart: (me) => this.logger.log(`Bot de Telegram @${me.username} activo`) });
  }

  async onModuleDestroy() {
    await this.bot?.stop();
  }

  private async record(ctx: Context, messageKey: string, text: string, transcript?: string) {
    const result = await this.service.record(String(ctx.chat?.id), messageKey, text);
    const heard = transcript ? `🎙️ "${transcript}"\n\n` : '';
    if (result.kind !== 'recorded') return ctx.reply(heard + message(result));
    return ctx.reply(heard + message(result), {
      reply_markup: new InlineKeyboard().text('Deshacer', `undo:${result.eventId}`),
    });
  }
}

function message(result: RecordResult): string {
  switch (result.kind) {
    case 'not-linked':
      return 'Primero vincula tu cuenta: en la web toca "Vincular Telegram" y mándame /vincular CÓDIGO.';
    case 'need-time':
      return '¿De qué hora a qué hora? Por ejemplo: "de 4 a 5" o "media hora".';
    case 'invalid-time':
      return result.reason === 'futuro'
        ? 'Esa hora todavía no llega. Regístralo cuando termine.'
        : 'No entendí la hora. Prueba con "de 4 a 5" o "hace 20 min".';
    case 'recorded': {
      const client = result.client ?? 'Sin cliente (asígnalo en la revisión diaria)';
      const process = result.process ? ` · ${result.process}` : '';
      return `Registrado: ${client}${process} · ${localTime(result.start)}–${localTime(result.end)}`;
    }
  }
}
