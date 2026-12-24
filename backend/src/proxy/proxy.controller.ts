import {
  Body,
  Controller,
  HttpCode,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsObject, IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { FETCH_LIMIT, sendFetched } from './send-fetched';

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
  @Post()
  @HttpCode(200)
  @Throttle(FETCH_LIMIT)
  proxy(@Body() dto: ProxyRequestDto, @Res() res: Response) {
    return sendFetched({ url: dto.url, headers: dto.headers }, res);
  }
}
