// Catálogo: clientes, actividades, rutas y alias.
import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';

@Module({
  controllers: [CatalogController],
})
export class CatalogModule {}
