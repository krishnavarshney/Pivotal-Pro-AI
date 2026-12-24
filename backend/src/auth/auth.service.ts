import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, type User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  AuthLoginDto,
  AuthRegisterDto,
  ChangePasswordDto,
  CompleteProfileDto,
} from './dto/auth.dto';
import { TwilioService } from './twilio.service';

export const SESSION_SECONDS = 7 * 24 * 60 * 60;

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

// Held by a phone account until complete-profile; .invalid is reserved, so nobody can own the address
const placeholderEmail = (phoneNumber: string) =>
  `${phoneNumber}@phone.invalid`;

@Injectable()
export class AuthService {
  // Compared against when the email is unknown, so timing does not reveal which emails exist.
  private readonly dummyHash = bcrypt.hashSync(
    randomBytes(16).toString('hex'),
    10,
  );

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private twilioService: TwilioService,
  ) {}

  sendOtp(phoneNumber: string) {
    return this.twilioService.sendOtp(phoneNumber);
  }

  async verifyOtp(phoneNumber: string, code: string) {
    if (!(await this.twilioService.verifyOtp(phoneNumber, code)))
      throw new UnauthorizedException('Invalid OTP');
    let user = await this.prisma.user.findUnique({ where: { phoneNumber } });
    const isNewUser = !user;
    if (isNewUser) await this.assertSignupsOpen();
    user ??= await this.prisma.user.create({
      data: {
        phoneNumber,
        email: placeholderEmail(phoneNumber),
        name: 'Mobile User',
        passwordHash: '',
      },
    });
    return { token: this.issueToken(user), isNewUser };
  }

  async register(dto: AuthRegisterDto) {
    await this.assertSignupsOpen();
    // Older accounts may hold mixed-case emails, which the unique index alone would not catch.
    if (await this.findByEmail(dto.email))
      throw new ConflictException('User with this email already exists');
    const passwordHash = await bcrypt.hash(dto.password, 10);
    try {
      const user = await this.prisma.user.create({
        data: { email: dto.email.toLowerCase(), passwordHash, name: dto.name },
      });
      return this.issueToken(user);
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('User with this email already exists');
      throw error;
    }
  }

  async login(dto: AuthLoginDto) {
    const user = await this.findByEmail(dto.email);
    const valid = await bcrypt.compare(
      dto.password,
      user?.passwordHash || this.dummyHash,
    );
    if (!user || !valid)
      throw new UnauthorizedException('Invalid email or password');
    return this.issueToken(user);
  }

  async completeProfile(userId: string, dto: CompleteProfileDto) {
    // It takes no old password, so it is only for an account that is still unfinished
    const done = 'This account is already set up.';
    const { phoneNumber } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (!phoneNumber) throw new ForbiddenException(done);
    const existing = await this.findByEmail(dto.email);
    if (existing && existing.id !== userId)
      throw new ConflictException('Email already in use');
    try {
      const user = await this.prisma.user.update({
        // In the update itself, so two requests at once cannot both pass
        where: { id: userId, email: placeholderEmail(phoneNumber) },
        data: {
          name: dto.name,
          email: dto.email.toLowerCase(),
          ...(dto.password && {
            passwordHash: await bcrypt.hash(dto.password, 10),
          }),
        },
      });
      return this.issueToken(user);
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Email already in use');
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new ForbiddenException(done);
      throw error;
    }
  }

  updateName(userId: string, name: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { name },
      select: { id: true, name: true, email: true, role: true },
    });
  }

  // shortcut: other devices stay signed in until their session ends (7 days). Ending them needs a token version on the user.
  async changePassword(
    userId: string,
    { currentPassword, newPassword }: ChangePasswordDto,
  ) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    // 400, because the app treats 401 as an expired session
    if (!(await bcrypt.compare(currentPassword, user.passwordHash)))
      throw new BadRequestException('The current password is not right.');
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(newPassword, 10) },
    });
  }

  async deleteAccount(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (user.role === 'ADMIN')
      throw new ForbiddenException(
        'Admin accounts cannot be deleted from the app.',
      );
    await this.prisma.$transaction([
      // These foreign keys have no cascade in the original schema
      this.prisma.relationship.deleteMany({ where: { workspace: { userId } } }),
      this.prisma.user.delete({ where: { id: userId } }),
    ]);
  }

  private async assertSignupsOpen() {
    const setting = await this.prisma.systemConfig.findUnique({
      where: { key: 'allowSignups' },
    });
    if (setting?.value === false)
      throw new ForbiddenException('New sign-ups are closed.');
  }

  private findByEmail(email: string) {
    return this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
  }

  private issueToken(user: User) {
    if (user.suspended)
      throw new ForbiddenException('This account has been suspended.');
    return this.jwtService.sign({ sub: user.id });
  }
}
