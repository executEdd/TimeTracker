// Administración (B7): usuarios con su costo por hora, tarifas de clientes con vigencia y
// ajustes del despacho. Solo ADMIN y SUPERUSER; los ajustes los lee cualquiera.
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { hash } from 'bcryptjs';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsBoolean,
  IsDefined,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/roles';
import { PrismaService } from '../common/prisma.service';
import type { Prisma, Role } from '../generated/prisma/client';
import type { FirmNotice } from '../privacy/notice';
import { planNewRate } from './rates';

const ROLES = ['OPERATOR', 'SUPERVISOR', 'ADMIN', 'SUPERUSER'] as const;

class NewUserDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @IsEmail()
  email: string;

  @IsIn(ROLES)
  role: Role;

  @IsString()
  @MinLength(6)
  password: string;
}

class UserPatchDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsIn(ROLES)
  role?: Role;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

class CostDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  hourly_cost: number;
}

class NewRateDto {
  @IsUUID()
  client_id: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  hourly_rate: number;

  @IsISO8601({ strict: true })
  valid_from: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsISO8601({ strict: true })
  valid_to?: string | null;
}

const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;

class CaptureScheduleDto {
  /** 1 (lunes) a 7 (domingo). */
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  days: number[];

  @Matches(HOUR)
  start: string;

  /** 00:00 es la medianoche con que termina el día. */
  @Matches(HOUR)
  end: string;
}

const notEmpty = (_: unknown, value: unknown) => value !== '';

/** Datos del despacho para el aviso de privacidad. Vacíos, todavía no hay aviso. */
class PrivacyNoticeDto implements FirmNotice {
  @IsString()
  @MaxLength(200)
  firm_name: string;

  @IsString()
  @MaxLength(300)
  address: string;

  @ValidateIf(notEmpty)
  @IsEmail()
  contact_email: string;

  @ValidateIf(notEmpty)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  full_notice_url: string;
}

class SettingsDto {
  @IsInt()
  @Min(1)
  @Max(10)
  idle_threshold_minutes: number;

  @IsNumber()
  @Min(1)
  @Max(12)
  workday_hours: number;

  @IsDefined()
  @ValidateNested()
  @Type(() => CaptureScheduleDto)
  capture_schedule: CaptureScheduleDto;

  /** Lo que se borre no se recupera: el mínimo evita perder el mes en curso por un error. */
  @IsInt()
  @Min(30)
  @Max(1825)
  retention_days: number;

  @IsDefined()
  @ValidateNested()
  @Type(() => PrivacyNoticeDto)
  privacy_notice: PrivacyNoticeDto;

  /** Si todo el equipo usa la IA del despacho o solo administración. */
  @IsBoolean()
  ai_shared: boolean;

  /** Consultas a la IA por persona y día. */
  @IsInt()
  @Min(1)
  @Max(1000)
  ai_daily_limit: number;
}

/** El mismo horario por omisión que el agente (Schedule::default). */
export const DEFAULT_SETTINGS: SettingsDto = {
  idle_threshold_minutes: 5,
  workday_hours: 8,
  capture_schedule: { days: [1, 2, 3, 4, 5], start: '08:00', end: '19:00' },
  retention_days: 90,
  privacy_notice: { firm_name: '', address: '', contact_email: '', full_notice_url: '' },
  ai_shared: false,
  ai_daily_limit: 50,
};

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  cost: { select: { hourlyCost: true } },
} as const;
type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;
const toUser = ({ cost, ...u }: UserRow) => ({
  ...u,
  hourly_cost: cost ? Number(cost.hourlyCost) : null,
});

const rateInclude = { client: { select: { name: true } } } as const;
type RateRow = Prisma.ClientRateGetPayload<{ include: typeof rateInclude }>;
const day = (d: Date) => d.toISOString().slice(0, 10);
const toRate = (r: RateRow) => ({
  id: r.id,
  client_id: r.clientId,
  client_name: r.client.name,
  hourly_rate: Number(r.hourlyRate),
  valid_from: day(r.validFrom),
  valid_to: r.validTo ? day(r.validTo) : null,
});
const dateOf = (s: string) => new Date(`${s}T00:00:00Z`);
const uuid = new ParseUUIDPipe();

/** Lee los ajustes del despacho, con sus valores por omisión. */
export async function readSettings(prisma: PrismaService) {
  const rows = await prisma.setting.findMany();
  // Cada valor se guarda como JSON; los números de antes ("7.5") se leen igual.
  const saved = rows.filter((r) => r.key in DEFAULT_SETTINGS);
  return {
    ...DEFAULT_SETTINGS,
    ...Object.fromEntries(saved.map((r) => [r.key, JSON.parse(r.value)])),
  } as SettingsDto;
}

@Controller()
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('users')
  @Roles('ADMIN', 'SUPERUSER')
  async users() {
    const rows = await this.prisma.user.findMany({ select: userSelect, orderBy: { name: 'asc' } });
    return rows.map(toUser);
  }

  @Post('users')
  @Roles('ADMIN', 'SUPERUSER')
  async createUser(@Body() dto: NewUserDto) {
    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('Ya existe un usuario con ese correo');
    }
    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        role: dto.role,
        passwordHash: await hash(dto.password, 10),
      },
      select: userSelect,
    });
    return toUser(user);
  }

  @Patch('users/:id')
  @Roles('ADMIN', 'SUPERUSER')
  async updateUser(@Param('id', uuid) id: string, @Body() dto: UserPatchDto) {
    await this.findUser(id);
    const user = await this.prisma.user.update({
      where: { id },
      data: { name: dto.name?.trim(), role: dto.role, active: dto.active },
      select: userSelect,
    });
    return toUser(user);
  }

  @Put('users/:id/cost')
  @Roles('ADMIN', 'SUPERUSER')
  async setCost(@Param('id', uuid) id: string, @Body() dto: CostDto) {
    await this.findUser(id);
    await this.prisma.userCost.upsert({
      where: { userId: id },
      create: { userId: id, hourlyCost: dto.hourly_cost },
      update: { hourlyCost: dto.hourly_cost },
    });
    return toUser(await this.prisma.user.findUniqueOrThrow({ where: { id }, select: userSelect }));
  }

  private async findUser(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('No existe el usuario');
    return user;
  }

  @Get('rates')
  @Roles('ADMIN', 'SUPERUSER')
  async rates() {
    const rows = await this.prisma.clientRate.findMany({
      include: rateInclude,
      orderBy: [{ client: { name: 'asc' } }, { validFrom: 'desc' }],
    });
    return rows.map(toRate);
  }

  /**
   * Alta de tarifa. No puede traslaparse con otra del mismo cliente (valid_to null = abierta),
   * salvo la vigente sin fin que empezó antes: esa se cierra el día anterior (ver rates.ts).
   */
  @Post('rates')
  @Roles('ADMIN', 'SUPERUSER')
  async createRate(@Body() dto: NewRateDto) {
    if (!(await this.prisma.client.findUnique({ where: { id: dto.client_id } }))) {
      throw new BadRequestException('No existe el cliente');
    }
    const from = dateOf(dto.valid_from);
    const to = dto.valid_to ? dateOf(dto.valid_to) : null;
    if (to && to < from) throw new BadRequestException('La fecha final es anterior a la inicial');
    const rate = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.clientRate.findMany({
        where: { clientId: dto.client_id },
        select: { id: true, validFrom: true, validTo: true },
      });
      const plan = planNewRate(existing, from, to);
      if (plan.conflict) throw new ConflictException('Se traslapa con otra tarifa de este cliente');
      if (plan.close) {
        await tx.clientRate.update({
          where: { id: plan.close.id },
          data: { validTo: plan.close.validTo },
        });
      }
      return tx.clientRate.create({
        data: {
          clientId: dto.client_id,
          hourlyRate: dto.hourly_rate,
          validFrom: from,
          validTo: to,
        },
        include: rateInclude,
      });
    });
    return toRate(rate);
  }

  @Delete('rates/:id')
  @Roles('ADMIN', 'SUPERUSER')
  async deleteRate(@Param('id', uuid) id: string) {
    const rate = await this.prisma.clientRate.findUnique({ where: { id }, include: rateInclude });
    if (!rate) throw new NotFoundException('No existe la tarifa');
    await this.prisma.clientRate.delete({ where: { id } });
    return toRate(rate);
  }

  @Get('settings')
  settings() {
    return readSettings(this.prisma);
  }

  @Put('settings')
  @Roles('ADMIN', 'SUPERUSER')
  async saveSettings(@Body() dto: SettingsDto) {
    const { days, start, end } = dto.capture_schedule;
    if (end !== '00:00' && end <= start) {
      throw new BadRequestException('El horario debe terminar después de la hora de inicio');
    }
    await this.prisma.$transaction(
      Object.entries({
        idle_threshold_minutes: dto.idle_threshold_minutes,
        workday_hours: dto.workday_hours,
        capture_schedule: { days: [...days].sort(), start, end },
        retention_days: dto.retention_days,
        privacy_notice: {
          firm_name: dto.privacy_notice.firm_name.trim(),
          address: dto.privacy_notice.address.trim(),
          contact_email: dto.privacy_notice.contact_email,
          full_notice_url: dto.privacy_notice.full_notice_url,
        },
        ai_shared: dto.ai_shared,
        ai_daily_limit: dto.ai_daily_limit,
      }).map(([key, value]) =>
        this.prisma.setting.upsert({
          where: { key },
          create: { key, value: JSON.stringify(value) },
          update: { value: JSON.stringify(value) },
        }),
      ),
    );
    return readSettings(this.prisma);
  }
}
