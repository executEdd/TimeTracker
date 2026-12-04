// Catálogo (B7): clientes y procesos con sus reglas de clasificación (spec §3).
// Todos leen; ADMIN y SUPERUSER dan de alta y cambian. Solo ellos ven los inactivos.
import {
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, PartialType } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsHexColor,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { type AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../auth/roles';
import { PrismaService } from '../common/prisma.service';
import type { Client, Process } from '../generated/prisma/client';

class ClientInput {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @IsString()
  @MaxLength(13)
  rfc: string;

  @IsIn(['MORAL', 'FISICA'])
  type: 'MORAL' | 'FISICA';

  @IsBoolean()
  active: boolean;

  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  responsible_user_id: string | null;

  @IsArray()
  @IsString({ each: true })
  aliases: string[];

  @IsArray()
  @IsString({ each: true })
  folder_paths: string[];

  @IsArray()
  @IsString({ each: true })
  aspel_companies: string[];
}
class ClientPatch extends PartialType(ClientInput) {}

class ProcessInput {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @IsHexColor()
  color: string;

  @IsArray()
  @IsString({ each: true })
  executables: string[];

  @IsArray()
  @IsString({ each: true })
  keywords: string[];

  @IsArray()
  @IsString({ each: true })
  url_patterns: string[];

  @IsBoolean()
  is_external: boolean;

  @IsBoolean()
  active: boolean;
}
class ProcessPatch extends PartialType(ProcessInput) {}

const clean = (list?: string[]) =>
  list === undefined ? undefined : [...new Set(list.map((s) => s.trim()).filter(Boolean))];

const toClient = (c: Client) => ({
  id: c.id,
  name: c.name,
  rfc: c.rfc ?? '',
  type: c.type,
  active: c.status === 'ACTIVE',
  responsible_user_id: c.responsibleUserId,
  aliases: c.aliases,
  folder_paths: c.folderPaths,
  aspel_companies: c.aspelCompanies,
});

const toProcess = (p: Process) => ({
  id: p.id,
  code: p.code,
  name: p.name,
  color: p.color,
  executables: p.executables,
  keywords: p.keywords,
  url_patterns: p.urlPatterns,
  is_external: p.isExternal,
  active: p.active,
});

const isAdmin = (u: AuthUser) => u.role === 'ADMIN' || u.role === 'SUPERUSER';
const uuid = new ParseUUIDPipe();

@Controller('catalog')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}

  private clientData(dto: ClientPatch) {
    return {
      name: dto.name?.trim(),
      rfc: dto.rfc === undefined ? undefined : dto.rfc.trim().toUpperCase() || null,
      type: dto.type,
      status: dto.active === undefined ? undefined : dto.active ? 'ACTIVE' : 'INACTIVE',
      responsibleUserId: dto.responsible_user_id,
      aliases: clean(dto.aliases),
      folderPaths: clean(dto.folder_paths),
      aspelCompanies: clean(dto.aspel_companies),
    } as const;
  }

  private processData(dto: ProcessPatch) {
    return {
      name: dto.name?.trim(),
      color: dto.color,
      executables: clean(dto.executables),
      keywords: clean(dto.keywords),
      urlPatterns: clean(dto.url_patterns),
      isExternal: dto.is_external,
      active: dto.active,
    };
  }

  @Get('clients')
  async clients(@Req() req: { user: AuthUser }) {
    const rows = await this.prisma.client.findMany({
      where: isAdmin(req.user) ? {} : { status: 'ACTIVE' },
      orderBy: { name: 'asc' },
    });
    return rows.map(toClient);
  }

  @Post('clients')
  @Roles('ADMIN', 'SUPERUSER')
  async createClient(@Body() dto: ClientInput) {
    return toClient(await this.prisma.client.create({ data: this.clientData(dto) as never }));
  }

  @Patch('clients/:id')
  @Roles('ADMIN', 'SUPERUSER')
  async updateClient(@Param('id', uuid) id: string, @Body() dto: ClientPatch) {
    if (!(await this.prisma.client.findUnique({ where: { id } }))) {
      throw new NotFoundException('No existe el cliente');
    }
    return toClient(await this.prisma.client.update({ where: { id }, data: this.clientData(dto) }));
  }

  @Get('processes')
  async processes(@Req() req: { user: AuthUser }) {
    const rows = await this.prisma.process.findMany({
      where: isAdmin(req.user) ? {} : { active: true },
      orderBy: { code: 'asc' },
    });
    return rows.map(toProcess);
  }

  @Post('processes')
  @Roles('ADMIN', 'SUPERUSER')
  async createProcess(@Body() dto: ProcessInput) {
    await this.assertUniqueName(dto.name);
    const last = await this.prisma.process.aggregate({ _max: { code: true } });
    const process = await this.prisma.process.create({
      data: { ...this.processData(dto), code: (last._max.code ?? 0) + 1 } as never,
    });
    return toProcess(process);
  }

  @Patch('processes/:id')
  @Roles('ADMIN', 'SUPERUSER')
  async updateProcess(@Param('id', uuid) id: string, @Body() dto: ProcessPatch) {
    if (!(await this.prisma.process.findUnique({ where: { id } }))) {
      throw new NotFoundException('No existe el proceso');
    }
    if (dto.name) await this.assertUniqueName(dto.name, id);
    return toProcess(
      await this.prisma.process.update({ where: { id }, data: this.processData(dto) }),
    );
  }

  private async assertUniqueName(name: string, exceptId?: string) {
    const other = await this.prisma.process.findUnique({ where: { name: name.trim() } });
    if (other && other.id !== exceptId) {
      throw new ConflictException('Ya existe un proceso con ese nombre');
    }
  }
}
