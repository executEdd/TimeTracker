// Envío a la plataforma del cliente. Por ahora se usa el mock.
import { Module } from '@nestjs/common';
import { MockPlatformAdapter } from './mock-platform.adapter';
import { PLATFORM_ADAPTER } from './platform-adapter';

@Module({
  providers: [{ provide: PLATFORM_ADAPTER, useClass: MockPlatformAdapter }],
  exports: [PLATFORM_ADAPTER],
})
export class PlatformAdapterModule {}
