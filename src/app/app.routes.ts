import { Router, Routes } from '@angular/router';
import { LayoutComponent } from './layout/layout.component';
import { UilayoutComponent } from './uilayout/uilayout.component';
import { ComingsoonComponent } from '@views/otherPages/comingsoon/comingsoon.component';
import { ErrorComponent } from '@views/otherPages/error/error.component';
import { MaintenaceComponent } from '@views/otherPages/maintenace/maintenace.component';
import { AuthenticationService } from '@core/services/auth.service';
import { inject } from '@angular/core';
import { authGuard } from './guards/auth-guard.guard';
import { clientGuard } from './guards/client.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'index',
    pathMatch: 'full',
  },
  {
    path: 'resumen-del-dia',
    loadComponent: () => import('./views/daily-summary/daily-summary.component')
      .then((module) => module.DailySummaryComponent),
    canActivate: [authGuard, clientGuard],
    data: { title: 'Resumen del día' },
  },
  {
    path: 'cocina',
    loadComponent: () => import('./views/apps/orders/orders.component')
      .then((module) => module.OrdersComponent),
    canActivate: [authGuard, clientGuard],
    data: { title: 'Monitor de cocina V2', kitchenVersion: 2 },
  },
  {
    path: '',
    component: LayoutComponent,
    loadChildren: () =>
      import('./views/views.route').then((mod) => mod.VIEWS_ROUTES),
    canActivate: [authGuard],
  },
  {
    path: '',
    component: UilayoutComponent,
    loadChildren: () =>
      import('./UIcomponents/ui_route').then((mod) => mod.UI_ROUTE),
  },
  {
    path: 'auth',
    loadChildren: () =>
      import('./views/auth/auth.route').then((mod) => mod.AUTH_ROUTES),
  },
  {
    path: 'pages/comingsoon',
    component: ComingsoonComponent,
    data: { title: 'Coming Soon' },
  },
  {
    path: 'pages/404',
    component: ErrorComponent,
    data: { title: 'Error 400' },
  },
  {
    path: 'pages/maintenance',
    component: MaintenaceComponent,
    data: { title: 'Maintenance' },
  },
];
