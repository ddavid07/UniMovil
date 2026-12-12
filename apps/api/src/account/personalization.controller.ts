import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createRecentHistorySchema,
  resetPreferencesSchema,
  savedRouteCreateSchema,
  savedRoutePatchSchema,
  userPreferencesPatchSchema,
} from '@unimovil/contracts';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.service';
import { NotificationsService } from './notifications.service';
import { PersonalizationService } from './personalization.service';

@ApiTags('Cuenta y personalización')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('me')
export class PersonalizationController {
  constructor(
    @Inject(PersonalizationService)
    private readonly personalization: PersonalizationService,
    @Inject(NotificationsService)
    private readonly notifications: NotificationsService,
  ) {}

  @Get('notifications')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Consultar el buzón privado de avisos de la cuenta' })
  async listNotifications(@CurrentUser() user: AuthenticatedUser) {
    return { notifications: await this.notifications.listForUser(user.id) };
  }

  @Patch('notifications/:id/read')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Marcar como leído un aviso propio' })
  async markNotificationRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return { notification: await this.notifications.markRead(user.id, id) };
  }

  @Delete('notifications/:id')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  @ApiOperation({ summary: 'Eliminar un aviso propio del buzón' })
  async deleteNotification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    await this.notifications.deleteForUser(user.id, id);
  }

  @Delete('notifications')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  @ApiOperation({ summary: 'Vaciar el buzón de avisos propio' })
  async clearNotifications(@CurrentUser() user: AuthenticatedUser) {
    await this.notifications.clearForUser(user.id);
  }

  @Get('preferences')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Consultar preferencias privadas de la cuenta' })
  async getPreferences(@CurrentUser() user: AuthenticatedUser) {
    return { preferences: await this.personalization.getPreferences(user.id) };
  }

  @Patch('preferences')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Actualizar preferencias privadas con control de revisión' })
  async updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
  ) {
    const parsed = userPreferencesPatchSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Las preferencias indicadas no son válidas.',
      );
    }
    return {
      preferences: await this.personalization.updatePreferences(user.id, parsed.data),
    };
  }

  @Post('preferences/reset')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Restablecer preferencias a valores por defecto' })
  async resetPreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
  ) {
    const parsed = resetPreferencesSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException('La sección de restablecimiento no es válida.');
    }
    return {
      preferences: await this.personalization.resetPreferences(user.id, parsed.data),
    };
  }

  @Get('saved-routes')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Listar rutas habituales guardadas en la cuenta' })
  async listSavedRoutes(@CurrentUser() user: AuthenticatedUser) {
    return { routes: await this.personalization.listSavedRoutes(user.id) };
  }

  @Post('saved-routes')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Guardar una ruta habitual privada' })
  async createSavedRoute(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
  ) {
    const parsed = savedRouteCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'La ruta guardada no es válida.',
      );
    }
    return {
      route: await this.personalization.createSavedRoute(user.id, parsed.data),
    };
  }

  @Patch('saved-routes/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Editar una ruta habitual guardada' })
  async updateSavedRoute(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = savedRoutePatchSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Los cambios de la ruta no son válidos.',
      );
    }
    return {
      route: await this.personalization.updateSavedRoute(user.id, id, parsed.data),
    };
  }

  @Delete('saved-routes/:id')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  @ApiOperation({ summary: 'Eliminar una ruta guardada propia' })
  async deleteSavedRoute(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    await this.personalization.deleteSavedRoute(user.id, id);
  }

  @Get('history')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Consultar búsquedas y rutas recientes de la cuenta' })
  async listRecentHistory(@CurrentUser() user: AuthenticatedUser) {
    return { entries: await this.personalization.listRecentHistory(user.id) };
  }

  @Post('history')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Registrar búsqueda o ruta reciente si está habilitado' })
  async recordRecentHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
  ) {
    const parsed = createRecentHistorySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'La entrada de historial no es válida.',
      );
    }
    return this.personalization.recordRecentHistory(user.id, parsed.data);
  }

  @Delete('history/:id')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  @ApiOperation({ summary: 'Eliminar una entrada concreta del historial reciente' })
  async deleteRecentHistoryEntry(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    await this.personalization.deleteRecentHistoryEntry(user.id, id);
  }

  @Delete('history')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Vaciar el historial reciente completo de la cuenta' })
  async clearRecentHistory(@CurrentUser() user: AuthenticatedUser) {
    return this.personalization.clearRecentHistory(user.id);
  }

  @Get('personal-data')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Consultar resumen comprensible de los datos personales' })
  async getPersonalDataOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.personalization.getPersonalDataOverview(user);
  }
}
