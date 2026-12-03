// POST /classification/preview: qué cliente y proceso se detectan en una ventana (el "Ahora" del
// panel del agente). No guarda nada.
import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDefined, IsOptional, IsString, ValidateNested } from 'class-validator';
import { JwtAuthGuard } from '../auth/roles';
import { ClassificationService } from './classification.service';

class WindowDto {
  @IsString()
  process_name: string;

  @IsOptional()
  @IsString()
  window_title?: string;

  @IsOptional()
  @IsString()
  file_path?: string;

  @IsOptional()
  @IsString()
  url?: string;

  @IsOptional()
  @IsString()
  tab_title?: string;
}

class PreviewDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => WindowDto)
  window: WindowDto;
}

@Controller('classification')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class ClassificationController {
  constructor(private readonly classification: ClassificationService) {}

  @Post('preview')
  @HttpCode(200)
  preview(@Body() { window }: PreviewDto) {
    return this.classification.preview(window);
  }
}
