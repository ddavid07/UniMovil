import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { upsertNotificationDeviceSchema } from '@unimovil/contracts';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.service';
import { NotificationEventsService } from './notification-events.service';

@ApiTags('Notificaciones y dispositivos')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('me')
export class NotificationsController {
  constructor(
    @Inject(NotificationEventsService)
    private readonly notifications: NotificationEventsService,
  ) {}

  @Get('devices')
  @ApiOperation({
    summary: 'Listar dispositivos registrados en la cuenta sin exponer tokens',
  })
  async listDevices(@CurrentUser() user: AuthenticatedUser) {
    return { devices: await this.notifications.listDevices(user.id) };
  }

  @Put('devices')
  @ApiOperation({
    summary: 'Registrar o sincronizar estado de permiso de un dispositivo',
  })
  async upsertDevice(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    const parsed = upsertNotificationDeviceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Los datos del dispositivo no son válidos.',
      );
    }
    return { device: await this.notifications.upsertDevice(user.id, parsed.data) };
  }

  @Post('devices/:id/revoke')
  @HttpCode(200)
  @ApiOperation({ summary: 'Revocar el permiso y token de un dispositivo registrado' })
  async revokeDevice(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { device: await this.notifications.revokeDevice(user.id, id) };
  }

  @Delete('devices/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Eliminar un dispositivo registrado de la cuenta' })
  async deleteDevice(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    await this.notifications.deleteDevice(user.id, id);
  }

  @Get('notifications')
  @ApiOperation({ summary: 'Consultar bandeja autenticada de eventos relevantes' })
  async listNotifications(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.listNotifications(user.id);
  }

  @Patch('notifications/:id/read')
  @ApiOperation({ summary: 'Marcar una notificación propia como leída' })
  async markRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { notification: await this.notifications.markNotificationRead(user.id, id) };
  }

  @Post('notifications/read-all')
  @HttpCode(200)
  @ApiOperation({ summary: 'Marcar todas las notificaciones propias como leídas' })
  async markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.markAllNotificationsRead(user.id);
  }

  @Delete('notifications/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Eliminar una notificación de la bandeja propia' })
  async deleteNotification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    await this.notifications.deleteNotification(user.id, id);
  }
}
