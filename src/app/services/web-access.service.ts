import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { catchError, combineLatest, defer, distinctUntilChanged, filter, map, of, shareReplay, switchMap, tap, timeout } from 'rxjs';
import { SKIP_OFFLINE_QUEUE } from '../helper/offline.interceptor';

export interface WebVisit {
  name?: string;
  email?: string;
  emailVerified: boolean;
  occurredAt: string;
}

interface AccessPermission {
  canView: boolean;
}

@Injectable({ providedIn: 'root' })
export class WebAccessService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly startedVisit = 'mesero-web-visit';
  private readonly reportedVisit = 'mesero-web-visit-reported';
  private readonly params = { 'ngsw-bypass': 'true' };

  readonly canView$ = combineLatest([this.auth.isLoading$, this.auth.isAuthenticated$]).pipe(
    filter(([loading]) => !loading),
    map(([, authenticated]) => authenticated),
    distinctUntilChanged(),
    switchMap(authenticated => {
      if (!authenticated) {
        this.clearVisit();
        return of(false);
      }
      return defer(() => this.registerVisit()).pipe(
        timeout(10000),
        map(permission => permission.canView),
        catchError(() => of(false)),
      );
    }),
    shareReplay({ bufferSize: 1, refCount: false }),
  );

  getRecent() {
    return this.http.get<WebVisit[]>('/api/WebAccess', { params: this.params }).pipe(timeout(15000));
  }

  clearVisit(): void {
    try {
      sessionStorage.removeItem(this.startedVisit);
      sessionStorage.removeItem(this.reportedVisit);
    } catch {
      // El navegador puede bloquear el almacenamiento de sesión.
    }
  }

  private registerVisit() {
    const visitId = this.getVisitId();
    if (this.read(this.reportedVisit) === visitId) {
      return this.http.get<AccessPermission>('/api/WebAccess/Permission', { params: this.params });
    }
    return this.http.post<AccessPermission>('/api/WebAccess/Visit', { visitId }, {
      context: new HttpContext().set(SKIP_OFFLINE_QUEUE, true),
      params: this.params,
    }).pipe(tap(() => this.write(this.reportedVisit, visitId)));
  }

  private getVisitId(): string {
    const visitId = this.read(this.startedVisit) || crypto.randomUUID();
    this.write(this.startedVisit, visitId);
    return visitId;
  }

  private read(key: string): string | null {
    try { return sessionStorage.getItem(key); }
    catch { return null; }
  }

  private write(key: string, value: string): void {
    try { sessionStorage.setItem(key, value); }
    catch { /* La visita todavía se puede registrar sin almacenamiento local. */ }
  }
}
