// La IA del despacho (decisión 016): una sola llave, del proveedor que elija administración. Se prueba
// antes de guardarla, va cifrada y nunca se devuelve. También decide quién puede usarla y cuánto al día.
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readSettings } from '../admin/admin.controller';
import type { AuthUser } from '../auth/roles';
import { localToday } from '../common/local-day';
import { PrismaService } from '../common/prisma.service';
import { AiClient, type AiTarget, SERVER_MODEL } from './ai.client';
import { decryptKey, encryptKey } from './key-cipher';
import { chatModels, type ProviderId, suggestedModel } from './providers';

/** La fila única de `AiConfig`, y a quién queda atada la llave cifrada. */
const FIRM = 'firm';

const isAdmin = (user: AuthUser) => user.role === 'ADMIN' || user.role === 'SUPERUSER';

@Injectable()
export class AiConfigService {
  private readonly secret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiClient,
    config: ConfigService,
  ) {
    this.secret = config.getOrThrow<string>('JWT_SECRET');
  }

  /** La que guardó administración. Si cambió JWT_SECRET ya no se puede leer, y es como si no hubiera. */
  private async saved(): Promise<(AiTarget & { key: string }) | null> {
    const row = await this.prisma.aiConfig.findUnique({ where: { id: FIRM } });
    const key = row && decryptKey(row.encrypted, this.secret, FIRM);
    return row && key ? { provider: row.provider as ProviderId, model: row.model, key } : null;
  }

  private async current(): Promise<AiTarget | null> {
    const saved = await this.saved();
    if (saved) return saved;
    return this.ai.serverKey ? { provider: 'anthropic', model: SERVER_MODEL } : null;
  }

  async view() {
    const target = await this.current();
    return {
      provider: target?.provider ?? null,
      model: target?.model ?? null,
      last4: target?.key?.slice(-4) ?? null,
    };
  }

  /** Sin llave nueva, la guardada; pero nunca se manda la de un proveedor a otro. */
  private async keyFor(provider: ProviderId, key?: string): Promise<string> {
    if (key) return key;
    const saved = await this.saved();
    if (saved?.provider !== provider) throw new BadRequestException('Falta la llave de la API');
    return saved.key;
  }

  async models(provider: ProviderId, key?: string) {
    const target = { provider, key: await this.keyFor(provider, key) };
    const models = chatModels(await this.ai.models(target));
    return { models, suggested: suggestedModel(models) };
  }

  async save(input: { provider: ProviderId; model: string; key?: string }) {
    const { provider, model } = input;
    const key = await this.keyFor(provider, input.key);
    await this.ai.test({ provider, model, key });
    const data = { provider, model, encrypted: encryptKey(key, this.secret, FIRM) };
    await this.prisma.aiConfig.upsert({
      where: { id: FIRM },
      create: { id: FIRM, ...data },
      update: data,
    });
    return this.view();
  }

  async remove() {
    await this.prisma.aiConfig.deleteMany();
    return this.view();
  }

  async status(user: AuthUser) {
    const [target, settings] = await Promise.all([this.current(), readSettings(this.prisma)]);
    const enabled = target !== null && (isAdmin(user) || settings.ai_shared);
    return { enabled, model: enabled ? target.model : null };
  }

  /** Corre una consulta si hay IA, si este usuario la puede usar y si no llegó al tope del día. */
  async use<T>(user: AuthUser, request: (target: AiTarget) => Promise<T>): Promise<T> {
    const [target, settings] = await Promise.all([this.current(), readSettings(this.prisma)]);
    if (!target) throw new ServiceUnavailableException('La IA no está configurada');
    if (!isAdmin(user) && !settings.ai_shared) {
      throw new ForbiddenException('Administración no ha activado la IA para el equipo');
    }
    const day = localToday();
    const limit = settings.ai_daily_limit;
    // En una sola instrucción: dos consultas a la vez no pueden pasarse del tope.
    const counted = await this.prisma.$queryRaw<unknown[]>`
      INSERT INTO "AiUsage" ("userId", "date", "count") VALUES (${user.sub}::uuid, ${day}::date, 1)
      ON CONFLICT ("userId", "date") DO UPDATE SET "count" = "AiUsage"."count" + 1
      WHERE "AiUsage"."count" < ${limit}
      RETURNING "count"`;
    if (counted.length === 0) {
      const message = `Llegaste al tope de ${limit} consultas de hoy. Mañana puedes seguir`;
      throw new HttpException({ statusCode: 429, message }, 429);
    }
    try {
      return await request(target);
    } catch (e) {
      // Una consulta que falla no cuenta.
      await this.prisma.aiUsage.updateMany({
        where: { userId: user.sub, date: new Date(`${day}T00:00:00Z`), count: { gt: 0 } },
        data: { count: { decrement: 1 } },
      });
      throw e;
    }
  }
}
