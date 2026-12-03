// Implementación de prueba: registra el envío en el log y no llama a nada externo.
import { Injectable, Logger } from '@nestjs/common';
import { PlatformAdapter } from './platform-adapter';

@Injectable()
export class MockPlatformAdapter implements PlatformAdapter {
  private readonly logger = new Logger(MockPlatformAdapter.name);

  async sendBlocks(blockIds: string[]): Promise<void> {
    this.logger.log(`Envío simulado de ${blockIds.length} bloques`);
  }
}
