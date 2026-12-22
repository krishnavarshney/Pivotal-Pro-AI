import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Post,
  Put,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { UserId } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AiService } from './ai.service';
import { GenerateDto, ListModelsDto } from './dto/ai.dto';

@UseGuards(JwtAuthGuard)
@Throttle({ default: { limit: 30, ttl: 60_000 } })
@Controller('api/ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get('config')
  getConfig(@UserId() userId: string) {
    return this.ai.getConfig(userId);
  }

  @Put('config')
  updateConfig(@UserId() userId: string, @Body() config: Record<string, any>) {
    return this.ai.updateConfig(userId, config);
  }

  @HttpCode(200)
  @Post('models')
  async listModels(@UserId() userId: string, @Body() dto: ListModelsDto) {
    return { models: await this.ai.listModels(userId, dto) };
  }

  @HttpCode(200)
  @Post('generate')
  generate(@UserId() userId: string, @Body() dto: GenerateDto) {
    return this.ai.generate(userId, dto);
  }

  /** Server-sent events: `data: {"text": "..."}` per chunk, or `data: {"error": "..."}` if it breaks midway. */
  @HttpCode(200)
  @Post('generate/stream')
  async generateStream(
    @UserId() userId: string,
    @Body() dto: GenerateDto,
    @Res() res: Response,
  ) {
    const abort = new AbortController();
    res.on('close', () => abort.abort());
    const send = (data: object) => {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform'); // no-transform also keeps compression from buffering it
      }
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };
    try {
      for await (const text of this.ai.generateStream(
        userId,
        dto,
        abort.signal,
      ))
        send({ text });
    } catch (error) {
      // Before the first chunk a normal HTTP error is still possible
      if (!res.headersSent) throw error;
      send({
        error:
          error instanceof HttpException
            ? error.message
            : 'The AI response was interrupted.',
      });
    }
    res.end();
  }
}
