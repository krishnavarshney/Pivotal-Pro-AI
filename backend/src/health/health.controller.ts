import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';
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
    return { otpEnabled: otpConfigured() };
  }
}
