import { Module } from '@nestjs/common';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { StoriesController } from './stories.controller';
import { StoriesService } from './stories.service';

@Module({
  imports: [WorkspacesModule],
  controllers: [StoriesController],
  providers: [StoriesService],
})
export class StoriesModule {}
