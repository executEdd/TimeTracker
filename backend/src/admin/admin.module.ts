// Administración: usuarios, costos, tarifas y ajustes del despacho.
import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';

@Module({
  controllers: [AdminController],
})
export class AdminModule {}
