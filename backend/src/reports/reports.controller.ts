// Reportes (B8, spec §7). Los datos los arma ReportsService, que también usa la IA.
// OPERATOR ve solo sus datos. La rentabilidad solo la ven ADMIN y SUPERUSER: costos y tarifas son
// de administración.
import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { type AuthUser, JwtAuthGuard } from '../auth/roles';
import { ReportsService, range } from './reports.service';

type AuthReq = { user: AuthUser };

@Controller('reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  summary(@Req() req: AuthReq, @Query('from') f?: string, @Query('to') t?: string) {
    const { from, to } = range(f, t);
    return this.reports.summary(req.user, from, to);
  }

  @Get('profitability')
  profitability(@Req() req: AuthReq, @Query('from') f?: string, @Query('to') t?: string) {
    const { from, to } = range(f, t);
    return this.reports.profitability(req.user, from, to);
  }

  @Get('hours')
  hours(
    @Req() req: AuthReq,
    @Query('from') f?: string,
    @Query('to') t?: string,
    @Query('group_by') groupBy = 'client',
  ) {
    const { from, to } = range(f, t);
    return this.reports.hours(req.user, from, to, groupBy);
  }

  @Get('top-activities')
  topActivities(@Req() req: AuthReq, @Query('from') f?: string, @Query('to') t?: string) {
    const { from, to } = range(f, t);
    return this.reports.topActivities(req.user, from, to);
  }

  @Get('rework')
  rework(@Req() req: AuthReq, @Query('from') f?: string, @Query('to') t?: string) {
    const { from, to } = range(f, t);
    return this.reports.rework(req.user, from, to);
  }

  @Get('unregistered')
  unregistered(@Req() req: AuthReq, @Query('from') f?: string, @Query('to') t?: string) {
    const { from, to } = range(f, t);
    return this.reports.unregistered(req.user, from, to);
  }
}
