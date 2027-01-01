import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { UserId } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SharesService } from './shares.service';

const MAX_DAYS = 365;

@Controller('api')
export class SharesController {
  constructor(private readonly shares: SharesService) {}

  @UseGuards(JwtAuthGuard)
  @Get('pages/:id/share')
  async find(@UserId() userId: string, @Param('id') id: string) {
    return { share: await this.shares.find(userId, id) };
  }

  /** The page as gzipped JSON. `days` is how long the link works, 0 for no end. */
  @UseGuards(JwtAuthGuard)
  @Put('pages/:id/share')
  async save(
    @UserId() userId: string,
    @Param('id') id: string,
    @Query('days', ParseIntPipe) days: number,
    @Body() body: unknown,
  ) {
    if (!Buffer.isBuffer(body))
      throw new BadRequestException('Send the page as application/gzip.');
    if (days < 0 || days > MAX_DAYS)
      throw new BadRequestException(`Choose between 0 and ${MAX_DAYS} days.`);
    return { share: await this.shares.save(userId, id, body, days) };
  }

  @UseGuards(JwtAuthGuard)
  @Delete('pages/:id/share')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id') id: string) {
    return this.shares.remove(userId, id);
  }

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('shared/:token')
  async read(@Param('token') token: string, @Res() res: Response) {
    const bytes = await this.shares.read(token);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    // Turning a link off must work at once
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.end(bytes);
  }
}
