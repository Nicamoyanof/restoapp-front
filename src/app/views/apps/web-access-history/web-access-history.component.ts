import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { WebAccessService, WebVisit } from '@/app/services/web-access.service';

@Component({
  selector: 'app-web-access-history',
  templateUrl: './web-access-history.component.html',
  styles: `
    .access-search { width: min(100%, 22rem); }
  `,
})
export class WebAccessHistoryComponent implements OnInit {
  private readonly webAccess = inject(WebAccessService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dateFormat = new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Argentina/Buenos_Aires',
  });

  loading = true;
  error = '';
  readonly query = signal('');
  readonly visits = signal<WebVisit[]>([]);
  readonly filteredVisits = computed(() => {
    const text = this.query().trim().toLowerCase();
    return this.visits().filter(visit => [visit.email, visit.name]
      .some(value => value?.toLowerCase().includes(text)) || !text);
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.webAccess.getRecent().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: visits => {
        this.visits.set(visits);
        this.loading = false;
      },
      error: error => {
        this.visits.set([]);
        this.error = error.status === 403 ? 'Esta cuenta no tiene acceso al historial.'
          : 'No pudimos cargar el historial. Actualizá para volver a intentar.';
        this.loading = false;
      },
    });
  }

  visitTime(occurredAt: string): string {
    return this.dateFormat.format(new Date(occurredAt));
  }
}
