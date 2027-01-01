import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserId } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import {
  CreateProviderDto,
  PriorityDto,
  SettingDto,
  SuspendDto,
  ToggleDto,
} from './dto/admin.dto';

const page = (fallback: number) =>
  [new DefaultValuePipe(fallback), ParseIntPipe] as const;

@Controller('api/admin')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  getOverview() {
    return this.admin.getOverview();
  }

  @Get('usage')
  getUsageStats(@Query('period') period?: 'day' | 'week' | 'month') {
    return this.admin.getUsageStats(period);
  }

  @Get('providers')
  listProviders() {
    return this.admin.listProviders();
  }

  @Post('providers')
  createProvider(@Body() dto: CreateProviderDto, @UserId() adminId: string) {
    return this.admin.createProvider(dto, adminId);
  }

  @HttpCode(200)
  @Post('providers/:id/toggle')
  toggleProvider(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ToggleDto,
    @UserId() adminId: string,
  ) {
    return this.admin.updateProvider(
      id,
      { enabled: dto.enabled },
      'TOGGLE_PROVIDER',
      adminId,
    );
  }

  @HttpCode(200)
  @Post('providers/:id/priority')
  setPriority(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PriorityDto,
    @UserId() adminId: string,
  ) {
    return this.admin.updateProvider(
      id,
      { priority: dto.priority },
      'SET_PRIORITY',
      adminId,
    );
  }

  @HttpCode(200)
  @Post('providers/:id/delete')
  deleteProvider(
    @Param('id', ParseIntPipe) id: number,
    @UserId() adminId: string,
  ) {
    return this.admin.deleteProvider(id, adminId);
  }

  @Get('users')
  getUsers(
    @Query('skip', ...page(0)) skip: number,
    @Query('take', ...page(20)) take: number,
    @Query('search') search?: string,
  ) {
    return this.admin.getUsers(skip, take, search);
  }

  @HttpCode(200)
  @Post('users/:id/suspend')
  suspendUser(
    @Param('id') id: string,
    @Body() dto: SuspendDto,
    @UserId() adminId: string,
  ) {
    return this.admin.setSuspended(id, dto.suspended, adminId);
  }

  @Post('users/:id/reset-link')
  createResetLink(@Param('id') id: string, @UserId() adminId: string) {
    return this.admin.createResetLink(id, adminId);
  }

  @Get('audit')
  getAuditLogs(
    @Query('skip', ...page(0)) skip: number,
    @Query('take', ...page(50)) take: number,
  ) {
    return this.admin.getAuditLogs(skip, take);
  }

  @Get('settings')
  getSettings() {
    return this.admin.getSettings();
  }

  @HttpCode(200)
  @Post('settings')
  updateSetting(@Body() dto: SettingDto, @UserId() adminId: string) {
    return this.admin.updateSetting(dto.key, dto.value, adminId);
  }
}
