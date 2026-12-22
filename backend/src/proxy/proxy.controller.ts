import {
  BadGatewayException,
  Body,
  Controller,
  HttpCode,
  Logger,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsObject, IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { safeFetch } from './safe-fetch';

export class ProxyRequestDto {
  @IsString()
  url: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;
}

/** Fetches a user's REST data source server-side, because most APIs do not send CORS headers. */
@UseGuards(JwtAuthGuard)
@Controller('api/proxy')
export class ProxyController {
  private readonly logger = new Logger(ProxyController.name);

  @Post()
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async proxy(@Body() dto: ProxyRequestDto, @Res() res: Response) {
    let result: { status: number; body: Buffer };
    try {
      result = await safeFetch({ url: dto.url, headers: dto.headers });
    } catch (error) {
      this.logger.warn(`Proxy request failed: ${(error as Error).message}`);
      throw new BadGatewayException(
        `Could not reach the API: ${(error as Error).message}`,
      );
    }
    if (result.status >= 400)
      throw new BadGatewayException(
        `The API responded with status ${result.status}.`,
      );
    // Fixed type: upstream HTML must never render on our origin.
    res.type('application/json').send(result.body);
  }
}
