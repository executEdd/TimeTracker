// Reportes (B8, spec §7). Solo cuentan los bloques confirmados con cliente, salvo "sin
// registrar", que compara contra la jornada todo lo no descartado.
// OPERATOR ve solo sus datos y no ve la rentabilidad (costos y tarifas son de administración).
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { readSettings } from '../admin/admin.controller';
import { type AuthUser, JwtAuthGuard } from '../auth/roles';
import { effectiveSeconds, UNCLASSIFIED_COLOR } from '../blocks/block.dto';
import { PrismaService } from '../common/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import * as compute from './compute';

type AuthReq = { user: AuthUser };
const day = (d: Date) => d.toISOString().slice(0, 10);
const dateOf = (s: string) => new Date(`${s}T00:00:00Z`);

function range(from?: string, to?: string) {
  const ok = (s?: string): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  if (!ok(from) || !ok(to) || from > to) {
    throw new BadRequestException('from y to son AAAA-MM-DD, con from ≤ to');
  }
  return { from, to };
}

@Controller('reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private readonly prisma: PrismaService) {}

  private scope(user: AuthUser): Prisma.BlockWhereInput {
    return user.role === 'OPERATOR' ? { userId: user.sub } : {};
  }

  /** Bloques confirmados con cliente del rango, ya con nombres. */
  private async confirmed(
    user: AuthUser,
    from: string,
    to: string,
  ): Promise<compute.ReportBlock[]> {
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

  @Get('profitability')
  async profitability(@Req() req: AuthReq, @Query('from') f?: string, @Query('to') t?: string) {
    if (req.user.role === 'OPERATOR')
      throw new ForbiddenException('Solo supervisión y administración');
    const { from, to } = range(f, t);
    const [blocks, rates, costs] = await Promise.all([
      this.confirmed(req.user, from, to),
      this.prisma.clientRate.findMany(),
      this.prisma.userCost.findMany(),
    ]);
    return compute.profitability(
      blocks,
      rates.map((r) => ({
        clientId: r.clientId,
        hourlyRate: Number(r.hourlyRate),
        validFrom: day(r.validFrom),
        validTo: r.validTo ? day(r.validTo) : null,
      })),
      new Map(costs.map((c) => [c.userId, Number(c.hourlyCost)])),
    );
  }

  @Get('hours')
  async hours(
    @Req() req: AuthReq,
    @Query('from') f?: string,
    @Query('to') t?: string,
    @Query('group_by') groupBy = 'client',
  ) {
    const { from, to } = range(f, t);
    if (!['client', 'process', 'user'].includes(groupBy)) {
      throw new BadRequestException('group_by es client, process o user');
    }
    return compute.hours(await this.confirmed(req.user, from, to), groupBy as compute.HoursGroup);
  }

  @Get('top-activities')
  async topActivities(@Req() req: AuthReq, @Query('from') f?: string, @Query('to') t?: string) {
    const { from, to } = range(f, t);
    return compute.topActivities(await this.confirmed(req.user, from, to));
  }

  @Get('rework')
  async rework(@Req() req: AuthReq, @Query('from') f?: string, @Query('to') t?: string) {
    const { from, to } = range(f, t);
    return compute.rework(await this.confirmed(req.user, from, to));
  }

  @Get('unregistered')
  async unregistered(@Req() req: AuthReq, @Query('from') f?: string, @Query('to') t?: string) {
    const { from, to } = range(f, t);
    const days = compute.workdays(from, to);
    if (days.length > 93) throw new BadRequestException('El rango es de máximo tres meses');
    const [users, blocks, settings] = await Promise.all([
      this.prisma.user.findMany({
        where:
          req.user.role === 'OPERATOR'
            ? { id: req.user.sub }
            : { active: true, role: { in: ['OPERATOR', 'SUPERVISOR'] } },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.block.findMany({
        where: {
          ...this.scope(req.user),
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
