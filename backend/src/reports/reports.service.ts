// Datos de los reportes (B8, spec §7). Los usa el controlador y también la IA (decisión 010),
// con las mismas reglas: solo cuentan los bloques confirmados con cliente, salvo "sin registrar",
// que compara contra la jornada todo lo no descartado. OPERATOR ve solo sus datos y no ve la
// rentabilidad (costos y tarifas son de administración).
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { readSettings } from '../admin/admin.controller';
import type { AuthUser } from '../auth/roles';
import { effectiveSeconds, UNCLASSIFIED_COLOR } from '../blocks/block.dto';
import { localToday } from '../common/local-day';
import { PrismaService } from '../common/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import * as compute from './compute';
import * as summary from './summary';

const day = (d: Date) => d.toISOString().slice(0, 10);
const dateOf = (s: string) => new Date(`${s}T00:00:00Z`);

/** Valida un rango AAAA-MM-DD con from ≤ to. */
export function range(from?: string, to?: string) {
  const ok = (s?: string): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  if (!ok(from) || !ok(to) || from > to) {
    throw new BadRequestException('from y to son AAAA-MM-DD, con from ≤ to');
  }
  return { from, to };
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private scope(user: AuthUser): Prisma.BlockWhereInput {
    return user.role === 'OPERATOR' ? { userId: user.sub } : {};
  }

  /** Bloques confirmados con cliente del rango, ya con nombres. */
  async confirmed(user: AuthUser, from: string, to: string): Promise<compute.ReportBlock[]> {
    const rows = await this.prisma.block.findMany({
      where: {
        ...this.scope(user),
        status: 'CONFIRMED',
        clientId: { not: null },
        date: { gte: dateOf(from), lte: dateOf(to) },
      },
      include: {
        user: { select: { name: true } },
        client: { select: { name: true } },
        process: { select: { name: true, color: true } },
      },
    });
    return rows.map((b) => ({
      userId: b.userId,
      userName: b.user.name,
      date: day(b.date),
      clientId: b.clientId as string,
      clientName: b.client?.name ?? '',
      processId: b.processId,
      processName: b.process?.name ?? 'Sin proceso',
      processColor: b.process?.color ?? UNCLASSIFIED_COLOR,
      seconds: effectiveSeconds(b),
      reworkCause: b.reworkCause,
    }));
  }

  /** Tarifas de los clientes y costo por hora de cada usuario. Solo para supervisión y administración. */
  async ratesAndCosts(user: AuthUser) {
    if (user.role === 'OPERATOR') throw new ForbiddenException('Solo supervisión y administración');
    const [rates, costs] = await Promise.all([
      this.prisma.clientRate.findMany(),
      this.prisma.userCost.findMany(),
    ]);
    return {
      rates: rates.map(
        (r): compute.Rate => ({
          clientId: r.clientId,
          hourlyRate: Number(r.hourlyRate),
          validFrom: day(r.validFrom),
          validTo: r.validTo ? day(r.validTo) : null,
        }),
      ),
      costs: new Map(costs.map((c) => [c.userId, Number(c.hourlyCost)])),
    };
  }

  async profitability(user: AuthUser, from: string, to: string) {
    const { rates, costs } = await this.ratesAndCosts(user);
    return compute.profitability(await this.confirmed(user, from, to), rates, costs);
  }

  async hours(user: AuthUser, from: string, to: string, groupBy: string) {
    if (!['client', 'process', 'user'].includes(groupBy)) {
      throw new BadRequestException('group_by es client, process o user');
    }
    return compute.hours(await this.confirmed(user, from, to), groupBy as compute.HoursGroup);
  }

  async topActivities(user: AuthUser, from: string, to: string) {
    return compute.topActivities(await this.confirmed(user, from, to));
  }

  async rework(user: AuthUser, from: string, to: string) {
    return compute.rework(await this.confirmed(user, from, to));
  }

  /**
   * Tarjetas y alertas de arriba de los reportes: totales del periodo, los del periodo anterior
   * y lo que hay que mirar. El dinero, solo para supervisión y administración.
   */
  async summary(user: AuthUser, from: string, to: string) {
    const previous = summary.previousRange(from, to);
    const [current, before, unregistered, previousUnregistered, ratesAndCosts] = await Promise.all([
      this.confirmed(user, from, to),
      this.confirmed(user, previous.from, previous.to),
      this.pastUnregistered(user, from, to),
      this.pastUnregistered(user, previous.from, previous.to),
      user.role === 'OPERATOR' ? null : this.ratesAndCosts(user),
    ]);
    const profitOf = (blocks: compute.ReportBlock[]) =>
      ratesAndCosts && compute.profitability(blocks, ratesAndCosts.rates, ratesAndCosts.costs);
    const profit = profitOf(current);
    const previousProfit = profitOf(before);
    return {
      from,
      to,
      previous_from: previous.from,
      previous_to: previous.to,
      current: summary.periodTotals(current, profit, unregistered),
      previous: summary.periodTotals(before, previousProfit, previousUnregistered),
      alerts: summary.alerts({ current, previous: before, profit, previousProfit, unregistered }),
    };
  }

  /**
   * Tiempo no registrado solo de los días que ya terminaron (hoy todavía se está trabajando).
   * null si no queda ningún día o si el rango pasa de tres meses.
   */
  private async pastUnregistered(user: AuthUser, from: string, to: string) {
    const yesterday = new Date(Date.parse(`${localToday()}T00:00:00Z`) - 86_400_000)
      .toISOString()
      .slice(0, 10);
    const until = to < yesterday ? to : yesterday;
    if (until < from || compute.workdays(from, until).length > 93) return null;
    return this.unregistered(user, from, until);
  }

  async unregistered(user: AuthUser, from: string, to: string) {
    const days = compute.workdays(from, to);
    if (days.length > 93) throw new BadRequestException('El rango es de máximo tres meses');
    const [users, blocks, settings] = await Promise.all([
      this.prisma.user.findMany({
        where:
          user.role === 'OPERATOR'
            ? { id: user.sub }
            : { active: true, role: { in: ['OPERATOR', 'SUPERVISOR'] } },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.block.findMany({
        where: {
          ...this.scope(user),
          status: { not: 'DISCARDED' },
          date: { gte: dateOf(from), lte: dateOf(to) },
        },
        select: { userId: true, date: true, measuredSeconds: true, adjustedSeconds: true },
      }),
      readSettings(this.prisma),
    ]);
    return compute.unregistered(
      users,
      blocks.map((b) => ({ userId: b.userId, date: day(b.date), seconds: effectiveSeconds(b) })),
      days,
      Math.round(settings.workday_hours * 3600),
    );
  }
}
