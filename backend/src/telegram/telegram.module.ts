// Bot de Telegram para registrar actividades manuales por texto o voz.
import { Module } from '@nestjs/common';
import { ConsolidationModule } from '../consolidation/consolidation.module';
import { IngestModule } from '../ingest/ingest.module';
import { TelegramBot } from './telegram.bot';
import { TelegramController } from './telegram.controller';
import { TelegramService } from './telegram.service';

@Module({
  imports: [IngestModule, ConsolidationModule],
  controllers: [TelegramController],
  providers: [TelegramService, TelegramBot],
})
export class TelegramModule {}
