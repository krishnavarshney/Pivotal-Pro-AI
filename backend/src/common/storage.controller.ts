import { Controller, Get, UseGuards } from '@nestjs/common';
import { UserId } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { MAX_USER_BYTES, measureParts } from './storage';

@UseGuards(JwtAuthGuard)
@Controller('api/storage')
export class StorageController {
  constructor(private readonly prisma: PrismaService) {}

  /** What fills the account, counted the way the limit counts it. */
  @Get()
  async usage(@UserId() userId: string) {
    return {
      limit: MAX_USER_BYTES,
      parts: await measureParts(this.prisma, userId),
    };
  }
}
