import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { getJwtSecret } from '../common/secrets';

const fromCookieOrHeader = (req: Request): string | null => {
  const cookie = (req.cookies as Record<string, string> | undefined)?.jwt;
  if (cookie) return cookie;
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.slice(7) : null;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({
      jwtFromRequest: fromCookieOrHeader,
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
    });
  }

  async validate(payload: { sub: string; v?: number; aud?: string }) {
    // A link to reset a password is signed too, and must not open the account
    if (payload.aud) throw new UnauthorizedException();
    const found = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      // Never select passwordHash or aiConfig: this object is returned by /auth/profile
      select: {
        id: true,
        name: true,
        email: true,
        phoneNumber: true,
        role: true,
        suspended: true,
        createdAt: true,
        sessionVersion: true,
      },
    });
    if (!found) throw new UnauthorizedException();
    const { sessionVersion, ...user } = found;
    if (user.suspended || sessionVersion !== (payload.v ?? 0))
      throw new UnauthorizedException();
    return user;
  }
}
