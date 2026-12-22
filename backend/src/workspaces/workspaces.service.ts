import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWorkspaceDto, UpdateWorkspaceDto } from './dto/workspace.dto';

const withPages = {
  pages: {
    orderBy: { createdAt: 'asc' },
    include: { widgets: { orderBy: { createdAt: 'asc' } } },
  },
} satisfies Prisma.WorkspaceInclude;

@Injectable()
export class WorkspacesService {
  constructor(private prisma: PrismaService) {}

  create(userId: string, dto: CreateWorkspaceDto) {
    return this.prisma.workspace.create({
      data: { id: dto.id, name: dto.name, userId },
    });
  }

  findAll(userId: string) {
    return this.prisma.workspace.findMany({
      where: { userId },
      include: withPages,
      orderBy: { createdAt: 'asc' },
    });
  }

  async findOne(userId: string, id: string) {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id, userId },
      include: withPages,
    });
    if (!workspace) throw new NotFoundException('Workspace not found.');
    return workspace;
  }

  async update(userId: string, id: string, data: UpdateWorkspaceDto) {
    await this.assertOwner(userId, id);
    return this.prisma.workspace.update({ where: { id }, data });
  }

  async remove(userId: string, id: string) {
    await this.assertOwner(userId, id);
    await this.prisma.$transaction([
      this.prisma.relationship.deleteMany({ where: { workspaceId: id } }),
      this.prisma.workspace.delete({ where: { id } }),
    ]);
  }

  /** Every write that names a workspace goes through this, so ids from other accounts look nonexistent. */
  async assertOwner(userId: string, id: string) {
    const found = await this.prisma.workspace.count({ where: { id, userId } });
    if (!found) throw new NotFoundException('Workspace not found.');
  }
}
