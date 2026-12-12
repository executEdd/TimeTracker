// IA de la web, con el proveedor que elija el despacho (decisiones 010 y 016).
import { Module } from '@nestjs/common';
import { ReportsModule } from '../reports/reports.module';
import { AiClient } from './ai.client';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AiConfigController } from './ai-config.controller';
import { AiConfigService } from './ai-config.service';

@Module({
  imports: [ReportsModule],
  controllers: [AiController, AiConfigController],
  providers: [AiClient, AiConfigService, AiService],
})
export class AiModule {}
