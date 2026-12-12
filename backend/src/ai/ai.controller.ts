// IA de la web (decisión 010): estado, sugerencia y nota de un bloque, explicación de la
// rentabilidad y preguntas sobre los reportes. Sin llave, /ai/status dice enabled: false y las
// demás rutas responden 503.
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { type AuthUser, JwtAuthGuard } from '../auth/roles';
import { range } from '../reports/reports.service';
import { AiService } from './ai.service';

class ExplainDto {
  @IsISO8601({ strict: true })
  from: string;

  @IsISO8601({ strict: true })
  to: string;

  /** Sin cliente, explica el periodo completo. */
  @IsOptional()
  @IsUUID()
  client_id?: string;
}

class ChatTurnDto {
  @IsIn(['user', 'assistant'])
  role: 'user' | 'assistant';

  @IsString()
  @MaxLength(4000)
  content: string;
}

class AskDto {
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  question: string;

  /** Turnos anteriores de la misma conversación, del más viejo al más nuevo. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ChatTurnDto)
  history?: ChatTurnDto[];
}

type AuthReq = { user: AuthUser };
const uuid = new ParseUUIDPipe();

@Controller('ai')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly ai: AiService) {}

  /** Si este usuario tiene IA (la del despacho, si administración se la dio); sin ella, la web oculta sus botones. */
  @Get('status')
  status(@Req() req: AuthReq) {
    return this.ai.status(req.user);
  }

  @Post('blocks/:id/suggestion')
  @HttpCode(200)
  suggest(@Req() req: AuthReq, @Param('id', uuid) id: string) {
    return this.ai.suggest(req.user, id);
  }

  @Post('blocks/:id/description')
  @HttpCode(200)
  describe(@Req() req: AuthReq, @Param('id', uuid) id: string) {
    return this.ai.describe(req.user, id);
  }

  @Post('profitability/explanation')
  @HttpCode(200)
  explain(@Req() req: AuthReq, @Body() dto: ExplainDto) {
    const { from, to } = range(dto.from, dto.to);
    return this.ai.explain(req.user, from, to, dto.client_id);
  }

  @Post('ask')
  @HttpCode(200)
  ask(@Req() req: AuthReq, @Body() dto: AskDto) {
    return this.ai.ask(req.user, dto.question, dto.history);
  }
}
