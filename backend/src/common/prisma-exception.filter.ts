import {
  ArgumentsHost,
  Catch,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';

/** Turns database errors a client can act on into 4xx answers. Anything else stays a 500. */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  catch(error: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    if (error.code === 'P2002')
      return super.catch(new ConflictException('Already exists.'), host);
    if (error.code === 'P2025')
      return super.catch(new NotFoundException('Not found.'), host);
    super.catch(error, host);
  }
}
