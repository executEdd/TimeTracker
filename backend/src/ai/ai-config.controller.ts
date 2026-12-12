// /ai/config: la IA del despacho. Solo ADMIN y SUPERUSER.
import { Body, Controller, Delete, Get, HttpCode, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { IsIn, IsOptional, Matches } from 'class-validator';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/roles';
import { AiConfigService } from './ai-config.service';
import { PROVIDER_IDS, type ProviderId } from './providers';

class ModelsDto {
  @IsIn(PROVIDER_IDS)
  provider: ProviderId;

  /** Sin ella se usa la guardada, si es del mismo proveedor. */
  @IsOptional()
  @Matches(/^[\w.-]{10,300}$/, { message: 'Esa no parece una llave de API' })
  key?: string;
}

class AiConfigDto extends ModelsDto {
  @Matches(/^[\w./:@-]{1,200}$/, { message: 'Elige un modelo' })
  model: string;
}

@Controller('ai/config')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERUSER')
export class AiConfigController {
  constructor(private readonly config: AiConfigService) {}

  @Get()
  view() {
    return this.config.view();
  }

  @Post('models')
  @HttpCode(200)
  models(@Body() { provider, key }: ModelsDto) {
    return this.config.models(provider, key);
  }

  @Put()
  save(@Body() dto: AiConfigDto) {
    return this.config.save(dto);
  }

  @Delete()
  remove() {
    return this.config.remove();
  }
}
