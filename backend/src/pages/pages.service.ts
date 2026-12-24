import { Injectable, NotFoundException } from '@nestjs/common';
import { storageWrite } from '../common/storage';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { CreatePageDto, UpdatePageDto } from './dto/page.dto';

const include = { widgets: { orderBy: { createdAt: 'asc' as const } } };

@Injectable()
export class PagesService {
  constructor(
    private prisma: PrismaService,
    private workspaces: WorkspacesService,
  ) {}

  async create(userId: string, dto: CreatePageDto) {
    await this.workspaces.assertOwner(userId, dto.workspaceId);
    return storageWrite(this.prisma, userId, (tx) =>
      tx.page.create({ data: { ...dto, ownerId: userId }, include }),
    );
  }

  findAll(userId: string) {
    return this.prisma.page.findMany({
      where: { workspace: { userId } },
      include,
    });
  }

  async findOne(userId: string, id: string) {
    const page = await this.prisma.page.findFirst({
      where: { id, workspace: { userId } },
      include,
    });
    if (!page) throw new NotFoundException('Page not found.');
    return page;
  }

  async update(userId: string, id: string, data: UpdatePageDto) {
    await this.assertOwner(userId, id);
    return storageWrite(this.prisma, userId, (tx) =>
      tx.page.update({ where: { id }, data, include }),
    );
  }

  async remove(userId: string, id: string) {
    await this.assertOwner(userId, id);
    await this.prisma.page.delete({ where: { id } });
  }

  async assertOwner(userId: string, id: string) {
    const found = await this.prisma.page.count({
      where: { id, workspace: { userId } },
    });
    if (!found) throw new NotFoundException('Page not found.');
  }
}
