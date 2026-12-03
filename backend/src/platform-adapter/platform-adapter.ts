// Contrato para enviar los bloques confirmados a la plataforma del cliente.
export interface PlatformAdapter {
  sendBlocks(blockIds: string[]): Promise<void>;
}

export const PLATFORM_ADAPTER = Symbol('PLATFORM_ADAPTER');
