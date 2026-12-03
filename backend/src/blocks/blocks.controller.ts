// Bloques. Por ahora solo POST /blocks: actividad manual que registra el usuario (spec §5).
import { BadRequestException, Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { type AuthUser, JwtAuthGuard } from '../auth/roles';
import { PrismaService } from '../common/prisma.service';

class CreateBlockDto {
  @IsUUID()
  client_id: string;

  @IsUUID()
  process_id: string;

  /** Día local (America/Mexico_City), AAAA-MM-DD. */
  @IsISO8601({ strict: true })
  date: string;

  @IsInt()
  @Min(60)
  @Max(24 * 3600)
  duration_seconds: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

@Controller('blocks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class BlocksController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  async create(@Body() dto: CreateBlockDto, @Req() req: { user: AuthUser }) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dto.date)) {
      throw new BadRequestException('date debe ser AAAA-MM-DD');
    }
    const [client, process] = await Promise.all([
      this.prisma.client.findUnique({ where: { id: dto.client_id } }),
      this.prisma.process.findUnique({ where: { id: dto.process_id } }),
    ]);
    if (!client || !process) throw new BadRequestException('Cliente o proceso inexistente');

    const block = await this.prisma.block.create({
      data: {
        userId: req.user.sub,
        date: new Date(`${dto.date}T00:00:00Z`),
        clientId: client.id,
        processId: process.id,
        measuredSeconds: dto.duration_seconds,
        origin: 'MANUAL',
        notes: dto.notes?.trim() || null,
      },
    });
    return {
      id: block.id,
      date: dto.date,
      client_id: client.id,
      client_name: client.name,
      process_id: process.id,
      process_name: process.name,
      measured_seconds: block.measuredSeconds,
      origin: block.origin,
      status: block.status,
      notes: block.notes,
    };
  }
}
