// Protege /ingest: valida el token que el agente obtiene por usuario de Windows.
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

@Injectable()
export class AgentTokenGuard implements CanActivate {
  canActivate(_context: ExecutionContext): boolean {
    // TODO: validar el token del agente. Mientras tanto, niega todo.
    return false;
  }
}
