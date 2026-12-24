import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Twilio } from 'twilio';

/** SMS sign-in is optional: without credentials the app runs and the UI hides the option. */
export const otpConfigured = () =>
  Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_SERVICE_SID,
  );

@Injectable()
export class TwilioService {
  private readonly logger = new Logger(TwilioService.name);
  private client?: Twilio;

  private get verify() {
    if (!otpConfigured())
      throw new ServiceUnavailableException(
        'Mobile sign-in is not configured on this server.',
      );
    this.client ??= new Twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN,
    );
    return this.client.verify.v2.services(process.env.TWILIO_SERVICE_SID!);
  }

  async sendOtp(phoneNumber: string): Promise<void> {
    const verify = this.verify;
    try {
      await verify.verifications.create({ to: phoneNumber, channel: 'sms' });
    } catch (error) {
      this.logger.error(`Failed to send OTP: ${(error as Error).message}`);
      throw new BadGatewayException(
        'Could not send the code. Check the number and try again.',
      );
    }
  }

  async verifyOtp(phoneNumber: string, code: string): Promise<boolean> {
    const verify = this.verify;
    try {
      const check = await verify.verificationChecks.create({
        to: phoneNumber,
        code,
      });
      return check.status === 'approved';
    } catch (error) {
      // Twilio answers 404 once a verification has expired or been used
      this.logger.warn(`OTP check failed: ${(error as Error).message}`);
      return false;
    }
  }
}
