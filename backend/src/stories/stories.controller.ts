import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { UserId } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateStoryDto, UpdateStoryDto } from './dto/story.dto';
import { StoriesService } from './stories.service';

@UseGuards(JwtAuthGuard)
@Controller('api')
export class StoriesController {
  constructor(private readonly stories: StoriesService) {}

  @Post('workspaces/:workspaceId/stories')
  create(
    @UserId() userId: string,
    @Param('workspaceId') workspaceId: string,
    @Body() dto: CreateStoryDto,
  ) {
    return this.stories.create(userId, workspaceId, dto);
  }

  @Get('workspaces/:workspaceId/stories')
  findAll(@UserId() userId: string, @Param('workspaceId') workspaceId: string) {
    return this.stories.findAll(userId, workspaceId);
  }

  @Get('stories/:id')
  findOne(@UserId() userId: string, @Param('id') id: string) {
    return this.stories.findOne(userId, id);
  }

  @Put('stories/:id')
  update(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateStoryDto,
  ) {
    return this.stories.update(userId, id, dto);
  }

  @Delete('stories/:id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id') id: string) {
    return this.stories.remove(userId, id);
  }
}
