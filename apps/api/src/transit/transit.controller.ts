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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  adminTransitEntitiesQuerySchema,
  applyGtfsImportSchema,
  createManualTransitLineSchema,
  createManualTransitStopSchema,
  GTFS_MAX_UPLOAD_BYTES,
  previewGtfsImportMetadataSchema,
  recordTransitSourceCheckSchema,
  setTransitLocalStatusSchema,
  updateManualTransitLineSchema,
  updateManualTransitStopSchema,
} from '@unimovil/contracts';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.service';
import { AuditDeniedTarget, Roles, RolesGuard } from '../auth/roles.guard';
import { TransitImportService } from './transit-import.service';
import { TransitManagementService } from './transit-management.service';

@ApiTags('Transporte público')
@Controller('transit')
export class TransitPublicController {
  constructor(
    @Inject(TransitManagementService)
    private readonly transit: TransitManagementService,
  ) {}

  @Get('dataset')
  @ApiOperation({
    summary:
      'Consultar el catálogo vigente de líneas, paradas y horarios de transporte',
  })
  async getDataset() {
    return this.transit.getPublicTransitDataset();
  }
}

@ApiTags('Administración de transporte e importación GTFS')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('manager', 'admin')
@Controller('admin/transit')
export class AdminTransitController {
  constructor(
    @Inject(TransitManagementService)
    private readonly transit: TransitManagementService,
    @Inject(TransitImportService)
    private readonly imports: TransitImportService,
  ) {}

  @Get('stops')
  @AuditDeniedTarget('transit_stop', undefined, 'transit-stops-list')
  @ApiOperation({ summary: 'Listar paradas manuales y GTFS EMT' })
  async listStops(
    @Query() rawQuery: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = adminTransitEntitiesQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException('Los filtros de paradas no son válidos.');
    }
    response.setHeader('Cache-Control', 'no-store');
    return this.transit.listAdminStops(parsed.data);
  }

  @Post('stops')
  @AuditDeniedTarget('transit_stop', undefined, 'create-transit-stop')
  @ApiOperation({ summary: 'Crear una parada manual' })
  async createStop(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = createManualTransitStopSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Los datos de la parada no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return { stop: await this.transit.createManualStop(actor, parsed.data) };
  }

  @Patch('stops/:stopId')
  @AuditDeniedTarget('transit_stop', 'stopId')
  @ApiOperation({ summary: 'Editar una parada manual (rechaza registros GTFS EMT)' })
  async updateStop(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('stopId') stopId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = updateManualTransitStopSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Los datos de actualización no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return { stop: await this.transit.updateManualStop(actor, stopId, parsed.data) };
  }

  @Post('stops/:stopId/local-status')
  @HttpCode(200)
  @AuditDeniedTarget('transit_stop', 'stopId')
  @ApiOperation({
    summary: 'Desactivar o reactivar administrativamente una parada manual o GTFS',
  })
  async setStopLocalStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('stopId') stopId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = setTransitLocalStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'El cambio de estado local no es válido.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return { stop: await this.transit.setStopLocalStatus(actor, stopId, parsed.data) };
  }

  @Get('lines')
  @AuditDeniedTarget('transit_line', undefined, 'transit-lines-list')
  @ApiOperation({ summary: 'Listar líneas, recorridos y horarios manuales o GTFS EMT' })
  async listLines(
    @Query() rawQuery: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = adminTransitEntitiesQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException('Los filtros de líneas no son válidos.');
    }
    response.setHeader('Cache-Control', 'no-store');
    return this.transit.listAdminLines(parsed.data);
  }

  @Post('lines')
  @AuditDeniedTarget('transit_line', undefined, 'create-transit-line')
  @ApiOperation({ summary: 'Crear una línea manual con recorridos y horarios' })
  async createLine(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = createManualTransitLineSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Los datos de la línea no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return { line: await this.transit.createManualLine(actor, parsed.data) };
  }

  @Patch('lines/:lineId')
  @AuditDeniedTarget('transit_line', 'lineId')
  @ApiOperation({ summary: 'Editar una línea manual (rechaza registros GTFS EMT)' })
  async updateLine(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('lineId') lineId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = updateManualTransitLineSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Los datos de actualización no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return { line: await this.transit.updateManualLine(actor, lineId, parsed.data) };
  }

  @Post('lines/:lineId/local-status')
  @HttpCode(200)
  @AuditDeniedTarget('transit_line', 'lineId')
  @ApiOperation({
    summary: 'Desactivar o reactivar administrativamente una línea manual o GTFS',
  })
  async setLineLocalStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('lineId') lineId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = setTransitLocalStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'El cambio de estado local no es válido.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return { line: await this.transit.setLineLocalStatus(actor, lineId, parsed.data) };
  }

  @Get('health')
  @AuditDeniedTarget('transit_import', undefined, 'transit-health')
  @ApiOperation({
    summary:
      'Consultar salud, procedencia y fechas diferenciadas de la fuente GTFS EMT',
  })
  async getHealth(@Res({ passthrough: true }) response: Response) {
    response.setHeader('Cache-Control', 'no-store');
    return { health: await this.transit.getSourceHealth() };
  }

  @Post('health/check')
  @HttpCode(200)
  @AuditDeniedTarget('transit_import', undefined, 'transit-health-check')
  @ApiOperation({
    summary:
      'Registrar fecha de comprobación manual de la fuente sin alterar fechas de importación',
  })
  async recordHealthCheck(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = recordTransitSourceCheckSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Los datos de comprobación no son válidos.');
    }
    response.setHeader('Cache-Control', 'no-store');
    return { health: await this.transit.recordSourceCheck(actor, parsed.data) };
  }

  @Get('imports')
  @Roles('admin')
  @AuditDeniedTarget('transit_import', undefined, 'transit-imports-list')
  @ApiOperation({
    summary:
      'Consultar historial de previsualizaciones, fallos e importaciones GTFS EMT',
  })
  async listImports(@Res({ passthrough: true }) response: Response) {
    response.setHeader('Cache-Control', 'no-store');
    return { imports: await this.imports.listImportRuns() };
  }

  @Post('imports/preview')
  @Roles('admin')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: GTFS_MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  @AuditDeniedTarget('transit_import', undefined, 'gtfs-preview')
  @ApiOperation({
    summary: 'Validar un archivo ZIP GTFS EMT y generar vista previa en staging',
  })
  async previewImport(
    @CurrentUser() actor: AuthenticatedUser,
    @UploadedFile() file: { buffer?: Buffer; originalname?: string } | undefined,
    @Body() body: { providerUpdatedAt?: string | null },
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsedMeta = previewGtfsImportMetadataSchema.safeParse({
      providerUpdatedAt: body?.providerUpdatedAt || null,
    });
    if (!parsedMeta.success) {
      throw new BadRequestException(
        parsedMeta.error.issues[0]?.message ??
          'La fecha declarada por el proveedor no es válida.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      importRun: await this.imports.previewGtfsImport(
        actor,
        file,
        parsedMeta.data.providerUpdatedAt ?? null,
      ),
    };
  }

  @Post('imports/:importRunId/apply')
  @HttpCode(200)
  @Roles('admin')
  @AuditDeniedTarget('transit_import', 'importRunId')
  @ApiOperation({
    summary:
      'Confirmar y aplicar atómicamente una importación GTFS prevalidada sin errores bloqueantes',
  })
  async applyImport(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('importRunId') importRunId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = applyGtfsImportSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException('Los parámetros de confirmación no son válidos.');
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      importRun: await this.imports.applyGtfsImport(actor, importRunId, parsed.data),
    };
  }
}
