import { Module } from '@nestjs/common';
import { AccountController } from './account/account.controller';
import { PersonalizationController } from './account/personalization.controller';
import { PersonalizationService } from './account/personalization.service';
import { AccountsGovernanceController } from './accounts/accounts-governance.controller';
import { AccountsGovernanceService } from './accounts/accounts-governance.service';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { AuthService } from './auth/auth.service';
import { RolesGuard } from './auth/roles.guard';
import { CatalogAccessibilityService } from './catalog/catalog-accessibility.service';
import { CatalogCategoriesService } from './catalog/catalog-categories.service';
import { CatalogDataHealthService } from './catalog/catalog-data-health.service';
import { CatalogPlacesService } from './catalog/catalog-places.service';
import {
  AdminCatalogController,
  CatalogPublicController,
} from './catalog/catalog.controller';
import { DatabaseService } from './database/database.service';
import { HealthController } from './health.controller';
import { IncidentAuditService } from './incidents/incident-audit.service';
import { IncidentManagementController } from './incidents/incident-management.controller';
import { IncidentManagementService } from './incidents/incident-management.service';
import {
  IncidentsController,
  OwnIncidentsController,
} from './incidents/incidents.controller';
import { IncidentsService } from './incidents/incidents.service';
import {
  AdminNoticesController,
  NoticesController,
} from './notices/notices.controller';
import { NoticesService } from './notices/notices.service';
import { NotificationEventsService } from './notifications/notification-events.service';
import { NotificationsController } from './notifications/notifications.controller';
import { TransitImportService } from './transit/transit-import.service';
import { TransitManagementService } from './transit/transit-management.service';
import {
  AdminTransitController,
  TransitPublicController,
} from './transit/transit.controller';

@Module({
  controllers: [
    HealthController,
    AuthController,
    AccountController,
    PersonalizationController,
    NotificationsController,
    AccountsGovernanceController,
    IncidentsController,
    OwnIncidentsController,
    IncidentManagementController,
    NoticesController,
    AdminNoticesController,
    CatalogPublicController,
    AdminCatalogController,
    TransitPublicController,
    AdminTransitController,
  ],
  providers: [
    DatabaseService,
    AuthService,
    AuthGuard,
    RolesGuard,
    PersonalizationService,
    NotificationEventsService,
    AccountsGovernanceService,
    IncidentsService,
    IncidentAuditService,
    IncidentManagementService,
    NoticesService,
    CatalogCategoriesService,
    CatalogPlacesService,
    CatalogAccessibilityService,
    CatalogDataHealthService,
    TransitManagementService,
    TransitImportService,
  ],
})
export class AppModule {}
