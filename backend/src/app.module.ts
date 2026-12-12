import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AdminModule } from './admin/admin.module';
import { AgentModule } from './agent/agent.module';
import { AiModule } from './ai/ai.module';
import { AuthModule } from './auth/auth.module';
import { BlocksModule } from './blocks/blocks.module';
import { CatalogModule } from './catalog/catalog.module';
import { ClassificationModule } from './classification/classification.module';
import { CommonModule } from './common/common.module';
import configuration from './config/configuration';
import { ConsolidationModule } from './consolidation/consolidation.module';
import { IngestModule } from './ingest/ingest.module';
import { LearningModule } from './learning/learning.module';
import { PlatformAdapterModule } from './platform-adapter/platform-adapter.module';
import { PrivacyModule } from './privacy/privacy.module';
import { ProfileModule } from './profile/profile.module';
import { ReconciliationModule } from './reconciliation/reconciliation.module';
import { ReportsModule } from './reports/reports.module';
import { ReprocessingModule } from './reprocessing/reprocessing.module';
import { RetentionModule } from './retention/retention.module';
import { TelegramModule } from './telegram/telegram.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    CommonModule,
    AuthModule,
    AdminModule,
    AgentModule,
    IngestModule,
    CatalogModule,
    ClassificationModule,
    ConsolidationModule,
    BlocksModule,
    ReconciliationModule,
    ReprocessingModule,
    LearningModule,
    ReportsModule,
    PlatformAdapterModule,
    AiModule,
    TelegramModule,
    PrivacyModule,
    ProfileModule,
    RetentionModule,
  ],
})
export class AppModule {}
