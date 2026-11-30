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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  adminAccessibilityQuerySchema,
  adminCategoryQuerySchema,
  adminDataHealthQuerySchema,
  adminPlaceQuerySchema,
  createAccessibilityResourceSchema,
  createCatalogCategorySchema,
  createCatalogPlaceSchema,
  deactivateCatalogRecordSchema,
  publicAccessibilityQuerySchema,
  publicPlaceQuerySchema,
  publishCatalogRecordSchema,
  updateAccessibilityResourceSchema,
  updateCatalogCategorySchema,
  updateCatalogPlaceSchema,
  updateDataSourceStatusSchema,
} from '@unimovil/contracts';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.service';
import { AuditDeniedTarget, Roles, RolesGuard } from '../auth/roles.guard';
import { CatalogAccessibilityService } from './catalog-accessibility.service';
import { CatalogCategoriesService } from './catalog-categories.service';
import { CatalogDataHealthService } from './catalog-data-health.service';
import { CatalogPlacesService } from './catalog-places.service';

@ApiTags('Catálogo público del campus')
@Controller('catalog')
export class CatalogPublicController {
  constructor(
    @Inject(CatalogCategoriesService)
    private readonly categories: CatalogCategoriesService,
    @Inject(CatalogPlacesService) private readonly places: CatalogPlacesService,
    @Inject(CatalogAccessibilityService)
    private readonly accessibility: CatalogAccessibilityService,
  ) {}

  @Get('categories')
  @ApiOperation({ summary: 'Consultar categorías activas publicadas del campus' })
  async listCategories() {
    return this.categories.listPublicCategories();
  }

  @Get('places')
  @ApiOperation({ summary: 'Consultar lugares activos publicados del campus' })
  async listPlaces(@Query() rawQuery: Record<string, unknown>) {
    const parsed = publicPlaceQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException(
        'Los filtros de consulta de lugares no son válidos.',
      );
    }
    return this.places.listPublicPlaces(parsed.data);
  }

  @Get('places/:publicId')
  @ApiOperation({ summary: 'Consultar el detalle de un lugar publicado' })
  async getPlace(@Param('publicId') publicId: string) {
    return { place: await this.places.getPublicPlaceById(publicId) };
  }

  @Get('accessibility')
  @ApiOperation({ summary: 'Consultar recursos y estados de accesibilidad publicados' })
  async listAccessibility(@Query() rawQuery: Record<string, unknown>) {
    const parsed = publicAccessibilityQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException(
        'Los filtros de consulta de accesibilidad no son válidos.',
      );
    }
    return this.accessibility.listPublicAccessibility(parsed.data);
  }
}

@ApiTags('Administración de catálogo, accesibilidad y estado de datos')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('manager', 'admin')
@Controller('admin/catalog')
export class AdminCatalogController {
  constructor(
    @Inject(CatalogCategoriesService)
    private readonly categories: CatalogCategoriesService,
    @Inject(CatalogPlacesService) private readonly places: CatalogPlacesService,
    @Inject(CatalogAccessibilityService)
    private readonly accessibility: CatalogAccessibilityService,
    @Inject(CatalogDataHealthService)
    private readonly health: CatalogDataHealthService,
  ) {}

  @Get('categories')
  @AuditDeniedTarget('catalog_category', undefined, 'categories-list')
  @ApiOperation({ summary: 'Listar categorías en borrador, publicadas o desactivadas' })
  async listCategories(
    @Query() rawQuery: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = adminCategoryQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException('Los filtros de categorías no son válidos.');
    }
    response.setHeader('Cache-Control', 'no-store');
    return this.categories.listAdminCategories(parsed.data);
  }

  @Post('categories')
  @AuditDeniedTarget('catalog_category', undefined, 'create-category')
  @ApiOperation({ summary: 'Crear un borrador de categoría del catálogo' })
  async createCategory(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = createCatalogCategorySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Los datos de la categoría no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return { category: await this.categories.createCategory(actor, parsed.data) };
  }

  @Patch('categories/:categoryId')
  @AuditDeniedTarget('catalog_category', 'categoryId')
  @ApiOperation({
    summary: 'Editar un borrador o preparar una nueva revisión de categoría',
  })
  async updateCategory(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('categoryId') categoryId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = updateCatalogCategorySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ??
          'Los cambios de la categoría no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      category: await this.categories.updateCategory(actor, categoryId, parsed.data),
    };
  }

  @Post('categories/:categoryId/publish')
  @HttpCode(200)
  @AuditDeniedTarget('catalog_category', 'categoryId')
  @ApiOperation({
    summary: 'Publicar una categoría y propagar su revisión al catálogo público',
  })
  async publishCategory(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('categoryId') categoryId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = publishCatalogRecordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Debe indicarse expectedRevision para publicar.');
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      category: await this.categories.publishCategory(
        actor,
        categoryId,
        parsed.data.expectedRevision,
      ),
    };
  }

  @Post('categories/:categoryId/deactivate')
  @HttpCode(200)
  @AuditDeniedTarget('catalog_category', 'categoryId')
  @ApiOperation({ summary: 'Desactivar lógicamente una categoría sin lugares activos' })
  async deactivateCategory(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('categoryId') categoryId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = deactivateCatalogRecordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ??
          'La desactivación exige motivo y revisión esperada.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      category: await this.categories.deactivateCategory(
        actor,
        categoryId,
        parsed.data.expectedRevision,
        parsed.data.reason,
      ),
    };
  }

  @Get('places')
  @AuditDeniedTarget('catalog_place', undefined, 'places-list')
  @ApiOperation({ summary: 'Listar lugares del catálogo para gestión editorial' })
  async listPlaces(
    @Query() rawQuery: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = adminPlaceQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException('Los filtros de lugares no son válidos.');
    }
    response.setHeader('Cache-Control', 'no-store');
    return this.places.listAdminPlaces(parsed.data);
  }

  @Get('places/:placeId')
  @AuditDeniedTarget('catalog_place', 'placeId')
  @ApiOperation({ summary: 'Consultar detalle administrativo de un lugar' })
  async getPlaceDetail(
    @Param('placeId') placeId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');
    return { place: await this.places.getAdminPlaceDetail(placeId) };
  }

  @Post('places')
  @AuditDeniedTarget('catalog_place', undefined, 'create-place')
  @ApiOperation({ summary: 'Crear un nuevo lugar en estado borrador' })
  async createPlace(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = createCatalogPlaceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Los datos del lugar no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return { place: await this.places.createPlace(actor, parsed.data) };
  }

  @Patch('places/:placeId')
  @AuditDeniedTarget('catalog_place', 'placeId')
  @ApiOperation({
    summary: 'Editar un borrador o preparar una nueva revisión de lugar',
  })
  async updatePlace(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('placeId') placeId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = updateCatalogPlaceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Los cambios del lugar no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return { place: await this.places.updatePlace(actor, placeId, parsed.data) };
  }

  @Post('places/:placeId/publish')
  @HttpCode(200)
  @AuditDeniedTarget('catalog_place', 'placeId')
  @ApiOperation({ summary: 'Publicar un lugar y actualizar la proyección pública' })
  async publishPlace(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('placeId') placeId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = publishCatalogRecordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Debe indicarse expectedRevision para publicar.');
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      place: await this.places.publishPlace(
        actor,
        placeId,
        parsed.data.expectedRevision,
      ),
    };
  }

  @Post('places/:placeId/deactivate')
  @HttpCode(200)
  @AuditDeniedTarget('catalog_place', 'placeId')
  @ApiOperation({ summary: 'Desactivar lógicamente un lugar conservando su historial' })
  async deactivatePlace(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('placeId') placeId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = deactivateCatalogRecordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ??
          'La desactivación exige motivo y revisión esperada.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      place: await this.places.deactivatePlace(
        actor,
        placeId,
        parsed.data.expectedRevision,
        parsed.data.reason,
      ),
    };
  }

  @Get('accessibility')
  @AuditDeniedTarget('accessibility_resource', undefined, 'accessibility-list')
  @ApiOperation({ summary: 'Listar recursos de accesibilidad y estados de certeza' })
  async listAccessibility(
    @Query() rawQuery: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = adminAccessibilityQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException('Los filtros de accesibilidad no son válidos.');
    }
    response.setHeader('Cache-Control', 'no-store');
    return this.accessibility.listAdminAccessibility(parsed.data);
  }

  @Get('accessibility/:resourceId')
  @AuditDeniedTarget('accessibility_resource', 'resourceId')
  @ApiOperation({ summary: 'Consultar detalle administrativo de un recurso accesible' })
  async getAccessibilityDetail(
    @Param('resourceId') resourceId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');
    return {
      resource: await this.accessibility.getAdminAccessibilityDetail(resourceId),
    };
  }

  @Post('accessibility')
  @AuditDeniedTarget('accessibility_resource', undefined, 'create-accessibility')
  @ApiOperation({ summary: 'Registrar un recurso de accesibilidad en estado unknown' })
  async createAccessibility(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = createAccessibilityResourceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ??
          'Los datos del recurso de accesibilidad no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      resource: await this.accessibility.createAccessibilityResource(
        actor,
        parsed.data,
      ),
    };
  }

  @Patch('accessibility/:resourceId')
  @AuditDeniedTarget('accessibility_resource', 'resourceId')
  @ApiOperation({ summary: 'Actualizar estado de certeza o datos de accesibilidad' })
  async updateAccessibility(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('resourceId') resourceId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = updateAccessibilityResourceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ??
          'Los cambios de accesibilidad no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      resource: await this.accessibility.updateAccessibilityResource(
        actor,
        resourceId,
        parsed.data,
      ),
    };
  }

  @Post('accessibility/:resourceId/publish')
  @HttpCode(200)
  @AuditDeniedTarget('accessibility_resource', 'resourceId')
  @ApiOperation({ summary: 'Publicar un recurso de accesibilidad revisado' })
  async publishAccessibility(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('resourceId') resourceId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = publishCatalogRecordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Debe indicarse expectedRevision para publicar.');
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      resource: await this.accessibility.publishAccessibilityResource(
        actor,
        resourceId,
        parsed.data.expectedRevision,
      ),
    };
  }

  @Post('accessibility/:resourceId/deactivate')
  @HttpCode(200)
  @AuditDeniedTarget('accessibility_resource', 'resourceId')
  @ApiOperation({ summary: 'Desactivar lógicamente un recurso de accesibilidad' })
  async deactivateAccessibility(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('resourceId') resourceId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = deactivateCatalogRecordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ??
          'La desactivación exige motivo y revisión esperada.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      resource: await this.accessibility.deactivateAccessibilityResource(
        actor,
        resourceId,
        parsed.data.expectedRevision,
        parsed.data.reason,
      ),
    };
  }

  @Get('data-health')
  @AuditDeniedTarget('data_source', undefined, 'data-health')
  @ApiOperation({
    summary: 'Consultar salud, procedencia, vencimiento y errores de datos',
  })
  async getDataHealth(
    @Query() rawQuery: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = adminDataHealthQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException('Los filtros de estado de datos no son válidos.');
    }
    response.setHeader('Cache-Control', 'no-store');
    return this.health.getDataHealth(parsed.data);
  }

  @Patch('data-sources/:datasetKey')
  @AuditDeniedTarget('data_source', 'datasetKey')
  @ApiOperation({
    summary: 'Registrar revisión o estado de sincronización de un conjunto',
  })
  async updateDataSourceHealth(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('datasetKey') datasetKey: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const parsed = updateDataSourceStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Los datos de actualización no son válidos.',
      );
    }
    response.setHeader('Cache-Control', 'no-store');
    return {
      dataset: await this.health.updateDataSourceHealth(actor, datasetKey, parsed.data),
    };
  }
}
