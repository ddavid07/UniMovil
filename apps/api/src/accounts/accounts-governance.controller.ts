import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  adminAccountQuerySchema,
  updateAccountRoleSchema,
  updateAccountStatusSchema,
} from '@unimovil/contracts';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.service';
import { AuditDeniedTarget, Roles, RolesGuard } from '../auth/roles.guard';
import { AccountsGovernanceService } from './accounts-governance.service';

@ApiTags('Administración de cuentas y roles')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
@Controller('admin/accounts')
export class AccountsGovernanceController {
  constructor(
    @Inject(AccountsGovernanceService)
    private readonly accounts: AccountsGovernanceService,
  ) {}

  @Get()
  @AuditDeniedTarget('account', undefined, 'accounts-directory')
  @ApiOperation({ summary: 'Buscar cuentas y consultar su estado y rol vigente' })
  async listAccounts(
    @Query() rawQuery: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = adminAccountQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException(
        'Los parámetros de búsqueda de cuentas no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return this.accounts.listAccounts(parsed.data);
  }

  @Patch(':userId/role')
  @AuditDeniedTarget('account', 'userId')
  @ApiOperation({ summary: 'Asignar o retirar roles administrativos de una cuenta' })
  async updateAccountRole(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('userId') userId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = updateAccountRoleSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ??
          'La solicitud de cambio de rol no es válida.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      account: await this.accounts.updateAccountRole(actor, userId, parsed.data),
    };
  }

  @Patch(':userId/status')
  @AuditDeniedTarget('account', 'userId')
  @ApiOperation({ summary: 'Activar, bloquear o desactivar una cuenta con motivo' })
  async updateAccountStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('userId') userId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = updateAccountStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ??
          'La solicitud de cambio de estado no es válida.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      account: await this.accounts.updateAccountStatus(actor, userId, parsed.data),
    };
  }
}
