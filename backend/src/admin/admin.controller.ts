import { Controller, Get, Post, Body, Param, UseGuards, Query, Req } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminGuard } from './admin.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('api/admin')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminController {
    constructor(private readonly adminService: AdminService) { }

    @Get('overview')
    getOverview() {
        return this.adminService.getOverview();
    }

    @Get('usage')
    getUsageStats(@Query('period') period: 'day' | 'week' | 'month') {
        return this.adminService.getUsageStats(period);
    }

    @Get('providers')
    listProviders() {
        return this.adminService.listProviders();
    }

    @Post('providers/:id/toggle')
    toggleProvider(@Param('id') id: string, @Body() body: { enabled: boolean }, @Req() req: any) {
        return this.adminService.toggleProvider(+id, body.enabled, req.user.id);
    }

    @Post('providers/:id/priority')
    setPriority(@Param('id') id: string, @Body() body: { priority: number }, @Req() req: any) {
        return this.adminService.setProviderPriority(+id, body.priority, req.user.id);
    }

    @Post('providers')
    createProvider(@Body() body: any, @Req() req: any) {
        return this.adminService.createProvider(body, req.user.id);
    }

    @Post('providers/:id/delete')
    deleteProvider(@Param('id') id: string, @Req() req: any) {
        return this.adminService.deleteProvider(+id, req.user.id);
    }

    @Get('users')
    getUsers(@Query('skip') skip: string, @Query('take') take: string, @Query('search') search: string) {
        return this.adminService.getUsers(
            skip ? +skip : 0,
            take ? +take : 20,
            search
        );
    }

    @Post('users/:id/suspend')
    suspendUser(@Param('id') id: string, @Req() req: any) {
        return this.adminService.suspendUser(id, req.user.id);
    }

    @Get('audit')
    getAuditLogs(@Query('skip') skip: string, @Query('take') take: string) {
        return this.adminService.getAuditLogs(skip ? +skip : 0, take ? +take : 50);
    }

    @Get('settings')
    getSettings() {
        return this.adminService.getSettings();
    }

    @Post('settings')
    updateSetting(@Body() body: { key: string; value: any }, @Req() req: any) {
        return this.adminService.updateSetting(body.key, body.value, req.user.id);
    }
}
