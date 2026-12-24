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
import { CreateWidgetDto, UpdateWidgetDto } from './dto/widget.dto';
import { WidgetsService } from './widgets.service';

@UseGuards(JwtAuthGuard)
@Controller('api/widgets')
export class WidgetsController {
  constructor(private readonly widgets: WidgetsService) {}

  @Post()
  create(@UserId() userId: string, @Body() dto: CreateWidgetDto) {
    return this.widgets.create(userId, dto);
  }

  @Get()
  findAll(@UserId() userId: string) {
    return this.widgets.findAll(userId);
  }

  @Get(':id')
  findOne(@UserId() userId: string, @Param('id') id: string) {
    return this.widgets.findOne(userId, id);
  }

  @Patch(':id')
  update(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateWidgetDto,
  ) {
    return this.widgets.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id') id: string) {
    return this.widgets.remove(userId, id);
  }
}
