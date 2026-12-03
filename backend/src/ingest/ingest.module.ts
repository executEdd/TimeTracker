// Ingesta: POST /ingest/events, con deduplicación por event_id.
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ClassificationModule } from '../classification/classification.module';
import { IngestController } from './ingest.controller';

@Module({
  imports: [AuthModule, ClassificationModule],
  controllers: [IngestController],
})
export class IngestModule {}
