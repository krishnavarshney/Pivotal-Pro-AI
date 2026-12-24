import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UserId } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreatePageDto, UpdatePageDto } from './dto/page.dto';
import { PagesService } from './pages.service';

@UseGuards(JwtAuthGuard)
@Controller('api/pages')
export class PagesController {
  constructor(private readonly pages: PagesService) {}

  @Post()
  create(@UserId() userId: string, @Body() dto: CreatePageDto) {
    return this.pages.create(userId, dto);
  }

  @Get()
  findAll(@UserId() userId: string) {
    return this.pages.findAll(userId);
  }

  @Get(':id')
  findOne(@UserId() userId: string, @Param('id') id: string) {
    return this.pages.findOne(userId, id);
  }

  @Patch(':id')
  update(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body() dto: UpdatePageDto,
  ) {
    return this.pages.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id') id: string) {
    return this.pages.remove(userId, id);
  }
}
