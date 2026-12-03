// Consolidación de eventos en bloques [Usuario + Fecha + Cliente + Actividad].
import { Module } from '@nestjs/common';
import { ConsolidationService } from './consolidation.service';

@Module({
  providers: [ConsolidationService],
  exports: [ConsolidationService],
})
export class ConsolidationModule {}
