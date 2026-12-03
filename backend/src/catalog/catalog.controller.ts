// Catálogo de solo lectura para el agente y la web: clientes y procesos activos.
import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/roles';
import { PrismaService } from '../common/prisma.service';

@Controller('catalog')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('clients')
  async clients() {
    const rows = await this.prisma.client.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { name: 'asc' },
    });
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      rfc: c.rfc,
      type: c.type,
      aliases: c.aliases,
      folder_paths: c.folderPaths,
      aspel_companies: c.aspelCompanies,
    }));
  }

  @Get('processes')
  async processes() {
    const rows = await this.prisma.process.findMany({
      where: { active: true },
      orderBy: { code: 'asc' },
    });
    return rows.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      color: p.color,
      executables: p.executables,
      keywords: p.keywords,
      url_patterns: p.urlPatterns,
      is_external: p.isExternal,
    }));
  }
}
