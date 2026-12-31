import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { UserId } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { FETCH_LIMIT, sendFetched } from '../proxy/send-fetched';
import { DataSourcesService } from './data-sources.service';
import {
  CreateDataSourceDto,
  UpdateDataSourceDto,
} from './dto/data-source.dto';

@UseGuards(JwtAuthGuard)
@Controller('api/data-sources')
export class DataSourcesController {
  constructor(private readonly dataSources: DataSourcesService) {}

  @Post()
  create(@UserId() userId: string, @Body() dto: CreateDataSourceDto) {
    return this.dataSources.create(userId, dto);
  }

  @Get()
  findAll(@UserId() userId: string, @Query('workspaceId') workspaceId: string) {
    return this.dataSources.findAll(userId, workspaceId);
  }

  @Get(':id')
  findOne(@UserId() userId: string, @Param('id') id: string) {
    return this.dataSources.findOne(userId, id);
  }

  @Patch(':id')
  update(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateDataSourceDto,
  ) {
    return this.dataSources.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id') id: string) {
    return this.dataSources.remove(userId, id);
  }

  /** The answer of the connected address, or of another page of it. The key and the site it goes to come from the database only. */
  @Post(':id/refresh')
  @HttpCode(200)
  @Throttle(FETCH_LIMIT)
  async refresh(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body('page') page: unknown,
    @Res() res: Response,
  ) {
    await sendFetched(await this.dataSources.getRequest(userId, id, page), res);
  }

  /** Rows as a gzipped JSON array (Content-Type: application/gzip), compressed by the browser. */
  @Put(':id/data')
  saveContent(
    @UserId() userId: string,
    @Param('id') id: string,
    @Query('rows', ParseIntPipe) rows: number,
    @Body() body: unknown,
  ) {
    if (!Buffer.isBuffer(body))
      throw new BadRequestException('Send the rows as application/gzip.');
    return this.dataSources.saveContent(userId, id, body, rows);
  }

  /** The stored bytes go out untouched; the browser inflates them. */
  @Get(':id/data')
  async getContent(
    @UserId() userId: string,
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const etag = await this.dataSources.getContentVersion(userId, id);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (!etag) return void res.send('[]');
    res.setHeader('Cache-Control', 'private, no-cache');
    res.setHeader('ETag', etag);
    if (req.headers['if-none-match']?.replace(/^W\//, '') === etag)
      return void res.status(304).end();
    const { bytes, encoding } = await this.dataSources.getContent(id);
    if (encoding === 'gzip') res.setHeader('Content-Encoding', 'gzip');
    res.end(bytes);
  }
}
