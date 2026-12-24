import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { AuthService, SESSION_SECONDS } from './auth.service';
import { UserId } from './current-user.decorator';
import {
  AuthLoginDto,
  AuthRegisterDto,
  ChangePasswordDto,
  CompleteProfileDto,
  SendOtpDto,
  UpdateProfileDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

const authLimit = Number(process.env.AUTH_RATE_LIMIT_PER_MINUTE) || 10;
const AuthThrottle = () =>
  Throttle({ default: { limit: authLimit, ttl: 60_000 } });

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @AuthThrottle()
  @Post('register')
  async register(
    @Body() dto: AuthRegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.startSession(req, res, await this.authService.register(dto));
    return { message: 'Registration successful' };
  }

  @AuthThrottle()
  @HttpCode(200)
  @Post('login')
  async login(
    @Body() dto: AuthLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.startSession(req, res, await this.authService.login(dto));
    return { message: 'Login successful' };
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@Req() req: Request) {
    return req.user;
  }

  @UseGuards(JwtAuthGuard)
  @Patch('profile')
  updateProfile(@UserId() userId: string, @Body() dto: UpdateProfileDto) {
    return this.authService.updateName(userId, dto.name);
  }

  @AuthThrottle()
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  @Post('password')
  async changePassword(
    @UserId() userId: string,
    @Body() dto: ChangePasswordDto,
  ) {
    await this.authService.changePassword(userId, dto);
    return { message: 'Password changed' };
  }

  @HttpCode(200)
  @Post('logout')
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.clearCookie('jwt', this.cookieOptions(req));
    return { message: 'Logout successful' };
  }

  // Every SMS costs money, so this limit is much tighter.
  @Throttle({ default: { limit: 3, ttl: 10 * 60_000 } })
  @HttpCode(200)
  @Post('send-otp')
  async sendOtp(@Body() dto: SendOtpDto) {
    await this.authService.sendOtp(dto.phoneNumber);
    return { message: 'OTP sent successfully' };
  }

  @AuthThrottle()
  @HttpCode(200)
  @Post('verify-otp')
  async verifyOtp(
    @Body() dto: VerifyOtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, isNewUser } = await this.authService.verifyOtp(
      dto.phoneNumber,
      dto.code,
    );
    this.startSession(req, res, token);
    return { message: 'Login successful', isNewUser };
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  @Post('complete-profile')
  async completeProfile(
    @UserId() userId: string,
    @Body() dto: CompleteProfileDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.startSession(
      req,
      res,
      await this.authService.completeProfile(userId, dto),
    );
    return { message: 'Profile updated successfully' };
  }

  /** Deletes the account and, by cascade, everything the user stored. */
  @UseGuards(JwtAuthGuard)
  @Delete('account')
  async deleteAccount(
    @UserId() userId: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.deleteAccount(userId);
    res.clearCookie('jwt', this.cookieOptions(req));
    return { message: 'Account deleted' };
  }

  private startSession(req: Request, res: Response, token: string) {
    res.cookie('jwt', token, {
      ...this.cookieOptions(req),
      maxAge: SESSION_SECONDS * 1000,
    });
  }

  private cookieOptions(req: Request): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' };
  }
}
