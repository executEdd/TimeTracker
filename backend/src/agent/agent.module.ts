// Endpoints que solo usa el agente de sesión (panel de la bandeja).
import { Module } from '@nestjs/common';
import { AgentController } from './agent.controller';

@Module({
  controllers: [AgentController],
})
export class AgentModule {}
