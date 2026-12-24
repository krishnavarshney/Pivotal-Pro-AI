import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { storageWrite } from '../common/storage';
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
    return storageWrite(this.prisma, userId, (tx) =>
      tx.workspace.create({ data: { id: dto.id, name: dto.name, userId } }),
    );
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

  async update(userId: string, id: string, dto: UpdateWorkspaceDto) {
    await this.assertOwner(userId, id);
    return storageWrite(this.prisma, userId, async (tx) => {
      if (dto.settings) {
        // Merged by the database, so two saves at the same moment both survive
        await tx.$executeRaw`UPDATE "Workspace" SET settings = COALESCE(settings, '{}'::jsonb) || ${JSON.stringify(dto.settings)}::jsonb WHERE id = ${id}`;
      }
      return tx.workspace.update({
        where: { id },
        data: { name: dto.name },
      });
    });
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
