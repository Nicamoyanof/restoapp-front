import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, timeout } from 'rxjs';
import { PrinterService, PrintingFailureReason, PrintingIncident } from '@/app/services/printer.service';

@Component({
  selector: 'app-printing-support',
  imports: [DatePipe, FormsModule],
  templateUrl: './printing-support.component.html',
})
export class PrintingSupportComponent implements OnInit {
  private readonly printerService = inject(PrinterService);
  readonly reasons: Record<PrintingFailureReason, string> = {
    no_printers: 'El instalador no detectó impresoras',
    invalid_list: 'El instalador devolvió una lista inválida',
    unreachable: 'Sin respuesta del instalador',
    timeout: 'Tiempo de espera agotado',
    http_error: 'El instalador devolvió un error',
    unexpected: 'Error inesperado',
    paper_not_printed: 'El cliente informó que no salió el papel',
  };

  clientId: number | null = null;
  incidents: PrintingIncident[] = [];
  loading = false;
  canViewAll = false;
  forbidden = false;
  error = '';

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    if (this.loading) return;

    this.loading = true;
    this.error = '';
    this.forbidden = false;
    this.incidents = [];
    try {
      const result = await firstValueFrom(this.printerService.getRecentFailures(this.clientId).pipe(timeout(10000)));
      this.canViewAll = result.canViewAll;
      this.incidents = result.incidents;
    } catch (error) {
      this.forbidden = error instanceof HttpErrorResponse && error.status === 403;
      if (!this.forbidden) this.error = 'No se pudieron cargar los problemas de impresión.';
    } finally {
      this.loading = false;
    }
  }
}
