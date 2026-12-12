// Autenticación: JWT para el frontend y token por usuario de Windows para el agente.
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { AgentTokenGuard } from './agent-token.guard';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './jwt.strategy';
import { loginThrottle } from './login-throttle';
import { RolesGuard } from './roles';

@Module({
  imports: [
    PassportModule,
    ThrottlerModule.forRoot(loginThrottle),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),
  ],
  controllers: [AuthController],
  providers: [JwtStrategy, AgentTokenGuard, RolesGuard],
  exports: [AgentTokenGuard, JwtModule],
})
export class AuthModule {}
