import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma, Provider } from '@prisma/client';
import { AuthService } from '../auth/auth.service';
import { encryptSecret, maskSecret, readKey } from '../common/secrets';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateProviderDto } from './dto/admin.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
const PERIOD_DAYS = { day: 1, week: 7, month: 30 };
const MAX_PAGE_SIZE = 100;

/** Keys never leave the server, so admins see the last four characters only. */
const hideKey = <T extends Provider>(provider: T) => {
  const key = readKey(provider.apiKeyMasked ?? undefined);
  return {
    ...provider,
    apiKeyMasked: provider.apiKeyMasked && maskSecret(key),
    keyUnreadable: Boolean(provider.apiKeyMasked) && !key,
  };
};

@Injectable()
export class AdminService {
  constructor(
    private prisma: PrismaService,
    private auth: AuthService,
  ) {}

  async getOverview() {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const [totalUsers, activeProviders, usage, storage] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.provider.count({ where: { enabled: true } }),
      this.prisma.tokenUsage.aggregate({
        where: { timestamp: { gte: startOfDay } },
        _sum: { tokensIn: true, tokensOut: true },
        _count: true,
      }),
      this.prisma.dataSourceContent.aggregate({ _sum: { byteSize: true } }),
    ]);
    return {
      totalUsers,
      activeProviders,
      requestsToday: usage._count,
      tokensToday: (usage._sum.tokensIn ?? 0) + (usage._sum.tokensOut ?? 0),
      storedBytes: storage._sum.byteSize ?? 0,
    };
  }

  async listProviders() {
    return (
      await this.prisma.provider.findMany({ orderBy: { priority: 'desc' } })
    ).map(hideKey);
  }

  async createProvider(
    { name, type, apiKey, models }: CreateProviderDto,
    adminId: string,
  ) {
    if (await this.prisma.provider.count({ where: { name } })) {
      throw new BadRequestException(
        'A provider with this name already exists.',
      );
    }
    const provider = await this.prisma.provider.create({
      data: {
        name,
        type,
        baseUrl: '',
        apiKeyMasked: encryptSecret(apiKey),
        config: { models },
      },
    });
    await this.audit(
      adminId,
      'CREATE_PROVIDER',
      `Provider ${provider.id}`,
      {},
      { name, type, models },
    );
    return hideKey(provider);
  }

  async updateProvider(
    id: number,
    data: { enabled?: boolean; priority?: number },
    action: string,
    adminId: string,
  ) {
    const provider = await this.prisma.provider.update({ where: { id }, data });
    await this.audit(adminId, action, `Provider ${id}`, {}, data);
    return hideKey(provider);
  }

  async deleteProvider(id: number, adminId: string) {
    const { name, type } = await this.prisma.provider.delete({ where: { id } });
    await this.audit(
      adminId,
      'DELETE_PROVIDER',
      `Provider ${id}`,
      { name, type },
      {},
    );
    return { id };
  }

  async getUsers(skip: number, take: number, search?: string) {
    const where: Prisma.UserWhereInput = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take: Math.min(take, MAX_PAGE_SIZE),
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          suspended: true,
          createdAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { users, total };
  }

  async setSuspended(id: string, suspended: boolean, adminId: string) {
    if (id === adminId)
      throw new BadRequestException('You cannot suspend your own account.');
    await this.prisma.user.update({ where: { id }, data: { suspended } });
    await this.audit(
      adminId,
      suspended ? 'SUSPEND_USER' : 'UNSUSPEND_USER',
      `User ${id}`,
      {},
      { suspended },
    );
    return { id, suspended };
  }

  /** An admin can take over an account with it, so it leaves a trace. */
  async createResetLink(id: string, adminId: string) {
    const token = await this.auth.createResetToken(id);
    await this.audit(adminId, 'RESET_LINK', `User ${id}`, {}, {});
    return { token };
  }

  getAuditLogs(skip: number, take: number) {
    return this.prisma.adminAudit.findMany({
      skip,
      take: Math.min(take, MAX_PAGE_SIZE),
      orderBy: { createdAt: 'desc' },
      include: { admin: { select: { name: true, email: true } } },
    });
  }

  /** One row per UTC day. Postgres does the counting, so this stays cheap as the tables grow. */
  getUsageStats(period: keyof typeof PERIOD_DAYS = 'month') {
    const since = new Date(
      Date.now() - (PERIOD_DAYS[period] ?? PERIOD_DAYS.month) * DAY_MS,
    );
    return this.prisma.$queryRaw`
      SELECT to_char(day, 'YYYY-MM-DD') AS date,
        (SELECT count(*)::int FROM "User" WHERE "createdAt" >= day AND "createdAt" < day + interval '1 day') AS "newUsers",
        (SELECT count(*)::int FROM "Workspace" WHERE "createdAt" >= day AND "createdAt" < day + interval '1 day') AS "newWorkspaces",
        (SELECT count(*)::int FROM "Widget" WHERE "createdAt" >= day AND "createdAt" < day + interval '1 day') AS "newWidgets",
        (SELECT coalesce(sum("tokensIn" + "tokensOut"), 0)::int FROM "TokenUsage"
          WHERE "timestamp" >= day AND "timestamp" < day + interval '1 day') AS tokens
      FROM generate_series(date_trunc('day', ${since}::timestamp), date_trunc('day', now() AT TIME ZONE 'UTC'), interval '1 day') AS day
      ORDER BY day`;
  }

  async getSettings() {
    return Object.fromEntries(
      (await this.prisma.systemConfig.findMany()).map((s) => [s.key, s.value]),
    );
  }

  async updateSetting(key: string, value: boolean, adminId: string) {
    await this.prisma.systemConfig.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
    await this.audit(
      adminId,
      'UPDATE_SETTING',
      `Setting ${key}`,
      {},
      { value },
    );
    return { [key]: value };
  }

  private audit(
    adminId: string,
    action: string,
    resource: string,
    before: object,
    after: object,
  ) {
    return this.prisma.adminAudit.create({
      data: {
        adminId,
        action,
        resource,
        beforeJson: JSON.stringify(before),
        afterJson: JSON.stringify(after),
      },
    });
  }
}
