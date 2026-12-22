import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { getJwtSecret } from '../common/secrets';
import { AuthController } from './auth.controller';
import { AuthService, SESSION_SECONDS } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { TwilioService } from './twilio.service';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: getJwtSecret(),
        signOptions: { expiresIn: SESSION_SECONDS },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, TwilioService],
})
export class AuthModule {}
