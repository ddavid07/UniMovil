import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  adminNoticeQueueQuerySchema,
  createAdminNoticeSchema,
  noticeCategories,
  publishAdminNoticeSchema,
  publicNoticeQuerySchema,
  updateAdminNoticeSchema,
  withdrawAdminNoticeSchema,
} from '@unimovil/contracts';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.service';
import { AuditDeniedTarget, Roles, RolesGuard } from '../auth/roles.guard';
import { NoticesService } from './notices.service';

@ApiTags('Avisos públicos')
@Controller('notices')
export class NoticesController {
  constructor(@Inject(NoticesService) private readonly notices: NoticesService) {}

  @Get()
  @ApiOperation({ summary: 'Consultar avisos y restricciones vigentes del campus' })
  @ApiQuery({ name: 'category', required: false, enum: noticeCategories })
  @ApiQuery({ name: 'isRestriction', required: false, type: Boolean })
  async listPublic(@Query() rawQuery: Record<string, unknown>) {
    const parsed = publicNoticeQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException(
        'Los filtros de consulta de avisos no son válidos.',
      );
    }
    return this.notices.listPublic(parsed.data);
  }

  @Get(':publicId')
  @ApiOperation({ summary: 'Consultar el detalle de un aviso público vigente' })
  async getPublicById(@Param('publicId') publicId: string) {
    return { notice: await this.notices.getPublicById(publicId) };
  }
}

@ApiTags('Administración de avisos')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Controller('admin/notices')
export class AdminNoticesController {
  constructor(@Inject(NoticesService) private readonly notices: NoticesService) {}

  @Get()
  @Roles('manager', 'admin')
  @AuditDeniedTarget('notice', undefined, 'notices-queue')
  @ApiOperation({
    summary: 'Listar avisos en borrador, programados, activos, caducados o retirados',
  })
  async listAdminNotices(
    @Query() rawQuery: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = adminNoticeQueueQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException(
        'Los filtros de consulta de avisos administrativos no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return this.notices.listAdminNotices(parsed.data);
  }

  @Get(':noticeId')
  @Roles('manager', 'admin')
  @AuditDeniedTarget('notice', 'noticeId')
  @ApiOperation({ summary: 'Consultar el detalle administrativo de un aviso' })
  async getAdminNoticeDetail(
    @Param('noticeId') noticeId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');
    return { notice: await this.notices.getAdminNoticeDetail(noticeId) };
  }

  @Post()
  @Roles('manager', 'admin')
  @AuditDeniedTarget('notice', undefined, 'create-notice')
  @ApiOperation({ summary: 'Crear un nuevo aviso en estado borrador' })
  async createNotice(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = createAdminNoticeSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    }
    response.setHeader('Cache-Control', 'no-store');
    return { notice: await this.notices.createNotice(user, parsed.data) };
  }

  @Patch(':noticeId')
  @Roles('manager', 'admin')
  @AuditDeniedTarget('notice', 'noticeId')
  @ApiOperation({
    summary: 'Editar un aviso en borrador o publicado manteniendo control optimista',
  })
  async updateNotice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('noticeId') noticeId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = updateAdminNoticeSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    }
    response.setHeader('Cache-Control', 'no-store');
    return { notice: await this.notices.updateNotice(user, noticeId, parsed.data) };
  }

  @Post(':noticeId/publish')
  @HttpCode(200)
  @Roles('manager', 'admin')
  @AuditDeniedTarget('notice', 'noticeId')
  @ApiOperation({
    summary: 'Publicar o programar la ventana de vigencia de un aviso',
  })
  async publishNotice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('noticeId') noticeId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = publishAdminNoticeSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    }
    response.setHeader('Cache-Control', 'no-store');
    return { notice: await this.notices.publishNotice(user, noticeId, parsed.data) };
  }

  @Post(':noticeId/withdraw')
  @HttpCode(200)
  @Roles('manager', 'admin')
  @AuditDeniedTarget('notice', 'noticeId')
  @ApiOperation({
    summary: 'Retirar un aviso antes o después de su caducidad conservando auditoría',
  })
  async withdrawNotice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('noticeId') noticeId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = withdrawAdminNoticeSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    }
    response.setHeader('Cache-Control', 'no-store');
    return { notice: await this.notices.withdrawNotice(user, noticeId, parsed.data) };
  }
}
