import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { MAX_USER_BYTES } from '../common/storage';
import { MAX_DATASET_BYTES } from '../data-sources/data-sources.service';
import { PrismaService } from '../prisma/prisma.service';
import { mailConfigured } from '../auth/mail.service';
import { otpConfigured } from '../auth/twilio.service';

@SkipThrottle()
@Controller('api')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('health')
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }

  /** Public flags the sign-in screen needs before a user exists. */
  @Get('config')
  config() {
    return {
      otpEnabled: otpConfigured(),
      mailEnabled: mailConfigured(),
      // The trial keeps to these, so its work fits into an account later
      limits: { dataset: MAX_DATASET_BYTES, user: MAX_USER_BYTES },
    };
  }
}
