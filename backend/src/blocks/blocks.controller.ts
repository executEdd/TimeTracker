// Bloques (B6): Mi día de la web y la actividad manual del agente.
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { type AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../auth/roles';
import { BlocksService } from './blocks.service';

class CreateBlockDto {
  @IsUUID()
  client_id: string;

  @IsUUID()
  process_id: string;

  /** Día local (America/Mexico_City), AAAA-MM-DD. */
  @IsISO8601({ strict: true })
  date: string;

  /** Duración en segundos. La web la manda como `seconds`; el agente, como `duration_seconds`. */
  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(24 * 3600)
  seconds?: number;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(24 * 3600)
  duration_seconds?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

class UpdateBlockDto {
  @IsOptional()
  @IsUUID()
  client_id?: string;

  @IsOptional()
  @IsUUID()
  process_id?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(24 * 3600)
  adjusted_seconds?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  adjust_reason?: string;

  @IsOptional()
  @IsBoolean()
  is_rework?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsIn(['CLIENT', 'FIRM'])
  rework_cause?: 'CLIENT' | 'FIRM' | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}

class ConfirmDto {
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  ids?: string[];

  @IsOptional()
  @IsISO8601({ strict: true })
  date?: string;
}

class MergeDto {
  @IsArray()
  @ArrayMinSize(2)
  @IsUUID('all', { each: true })
  ids: string[];
}

class SplitDto {
  @IsInt()
  @Min(60)
  seconds: number;

  @IsUUID()
  client_id: string;

  @IsUUID()
  process_id: string;
}

type AuthReq = { user: AuthUser };
const uuid = new ParseUUIDPipe();

@Controller('blocks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class BlocksController {
  constructor(private readonly blocks: BlocksService) {}

  /** Bloques de un día. SUPERVISOR o superior ve todos (o los de `user_id`). */
  @Get()
  list(@Req() req: AuthReq, @Query('date') date: string, @Query('user_id') userId?: string) {
    return this.blocks.list(req.user, date ?? '', userId);
  }

  /** Tramos con hora del día, para la línea de la jornada por hora. Mismos permisos que list. */
  @Get('timeline')
  timeline(@Req() req: AuthReq, @Query('date') date: string, @Query('user_id') userId?: string) {
    return this.blocks.timeline(req.user, date ?? '', userId);
  }

  /** Usuarios cuyo día se puede ver (SUPERVISOR o superior), para elegir en la revisión. */
  @Get('users')
  @UseGuards(RolesGuard)
  @Roles('SUPERVISOR', 'ADMIN', 'SUPERUSER')
  users() {
    return this.blocks.reviewUsers();
  }

  @Post()
  create(@Req() req: AuthReq, @Body() dto: CreateBlockDto) {
    const seconds = dto.seconds ?? dto.duration_seconds;
    if (seconds === undefined) throw new BadRequestException('Falta la duración (seconds)');
    return this.blocks.createManual(req.user, { ...dto, seconds });
  }

  @Post('confirm')
  @HttpCode(200)
  confirm(@Req() req: AuthReq, @Body() dto: ConfirmDto) {
    return this.blocks.confirm(req.user, dto);
  }

  @Post('merge')
  @HttpCode(200)
  merge(@Req() req: AuthReq, @Body() dto: MergeDto) {
    return this.blocks.merge(req.user, dto.ids);
  }

  @Get(':id/events')
  events(@Req() req: AuthReq, @Param('id', uuid) id: string) {
    return this.blocks.events(req.user, id);
  }

  @Patch(':id')
  update(@Req() req: AuthReq, @Param('id', uuid) id: string, @Body() dto: UpdateBlockDto) {
    return this.blocks.update(req.user, id, dto);
  }

  @Post(':id/split')
  @HttpCode(200)
  split(@Req() req: AuthReq, @Param('id', uuid) id: string, @Body() dto: SplitDto) {
    return this.blocks.split(req.user, id, dto);
  }

  @Post(':id/discard')
  @HttpCode(200)
  discard(@Req() req: AuthReq, @Param('id', uuid) id: string) {
    return this.blocks.discard(req.user, id);
  }
}
