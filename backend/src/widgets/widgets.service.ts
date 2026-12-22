import { Injectable, NotFoundException } from '@nestjs/common';
import { PagesService } from '../pages/pages.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWidgetDto, UpdateWidgetDto } from './dto/widget.dto';

@Injectable()
export class WidgetsService {
  constructor(
    private prisma: PrismaService,
    private pages: PagesService,
  ) {}

  async create(userId: string, dto: CreateWidgetDto) {
    await this.pages.assertOwner(userId, dto.pageId);
    return this.prisma.widget.create({ data: { ...dto, ownerId: userId } });
  }

  findAll(userId: string) {
    return this.prisma.widget.findMany({
      where: { page: { workspace: { userId } } },
    });
  }

  async findOne(userId: string, id: string) {
    const widget = await this.prisma.widget.findFirst({
      where: { id, page: { workspace: { userId } } },
    });
    if (!widget) throw new NotFoundException('Widget not found.');
    return widget;
  }

  async update(userId: string, id: string, data: UpdateWidgetDto) {
    await this.findOne(userId, id);
    return this.prisma.widget.update({ where: { id }, data });
  }

  async remove(userId: string, id: string) {
    await this.findOne(userId, id);
    await this.prisma.widget.delete({ where: { id } });
  }
}
