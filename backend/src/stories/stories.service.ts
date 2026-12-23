import { Injectable, NotFoundException } from '@nestjs/common';
import { storageWrite } from '../common/storage';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { CreateStoryDto, UpdateStoryDto } from './dto/story.dto';

@Injectable()
export class StoriesService {
  constructor(
    private prisma: PrismaService,
    private workspaces: WorkspacesService,
  ) {}

  async create(userId: string, workspaceId: string, dto: CreateStoryDto) {
    await this.workspaces.assertOwner(userId, workspaceId);
    return storageWrite(this.prisma, userId, (tx) =>
      tx.story.create({ data: { ...dto, workspaceId } }),
    );
  }

  findAll(userId: string, workspaceId: string) {
    return this.prisma.story.findMany({
      where: { workspaceId, workspace: { userId } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findOne(userId: string, id: string) {
    const story = await this.prisma.story.findFirst({
      where: { id, workspace: { userId } },
    });
    if (!story) throw new NotFoundException('Story not found.');
    return story;
  }

  async update(userId: string, id: string, data: UpdateStoryDto) {
    await this.findOne(userId, id);
    return storageWrite(this.prisma, userId, (tx) =>
      tx.story.update({ where: { id }, data }),
    );
  }

  async remove(userId: string, id: string) {
    await this.findOne(userId, id);
    await this.prisma.story.delete({ where: { id } });
  }
}
