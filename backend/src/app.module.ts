import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { StorageController } from './common/storage.controller';
import { PrismaExceptionFilter } from './common/prisma-exception.filter';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { WorkspacesModule } from './workspaces/workspaces.module';
import { PagesModule } from './pages/pages.module';
import { WidgetsModule } from './widgets/widgets.module';
import { DataSourcesModule } from './data-sources/data-sources.module';
import { AiModule } from './ai/ai.module';
import { SharesModule } from './shares/shares.module';
import { StoriesModule } from './stories/stories.module';
import { AdminModule } from './admin/admin.module';
import { ProxyController } from './proxy/proxy.controller';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../.env'] }),
    // In-memory counters are enough for one instance. Add shared storage before scaling out.
    ThrottlerModule.forRoot([
      { limit: Number(process.env.RATE_LIMIT_PER_MINUTE) || 300, ttl: 60_000 },
    ]),
    PrismaModule,
    AuthModule,
    WorkspacesModule,
    PagesModule,
    WidgetsModule,
    DataSourcesModule,
    AiModule,
    StoriesModule,
    SharesModule,
    AdminModule,
  ],
  controllers: [ProxyController, HealthController, StorageController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: PrismaExceptionFilter },
  ],
})
export class AppModule {}
