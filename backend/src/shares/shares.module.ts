import { Module } from '@nestjs/common';
import { PagesModule } from '../pages/pages.module';
import { SharesController } from './shares.controller';
import { SharesService } from './shares.service';

@Module({
  imports: [PagesModule],
  controllers: [SharesController],
  providers: [SharesService],
})
export class SharesModule {}
