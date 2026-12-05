import { LocalPrinter, PrinterService, PrintingFailure, PrintingStage } from '@/app/services/printer.service';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';

type Feedback = { tone: 'success' | 'warning' | 'danger'; text: string };

@Component({
  selector: 'app-dialog-print-ticket',
  imports: [FormsModule],
  templateUrl: './dialog-print-ticket.component.html',
  styleUrl: './dialog-print-ticket.component.scss',
})
export class DialogPrintTicketComponent implements OnInit {
  @Input() order: { id: number } | null = null;
  @Output() closeModal = new EventEmitter<void>();

  selectedPrinter = '';
  printers: LocalPrinter[] = [];
  checking = false;
  printing = false;
  diagnosis: Feedback | null = null;
  printResult: Feedback | null = null;
  supportReport: Feedback | null = null;
  reporting = false;

  constructor(private readonly printerService: PrinterService) {}

  ngOnInit(): void {
    void this.diagnosePrinter();
  }

  async diagnosePrinter(): Promise<void> {
    if (this.checking || this.printing) return;

    this.checking = true;
    this.diagnosis = null;
    const previousPrinter = this.selectedPrinter;
    this.printers = [];
    this.selectedPrinter = '';

    try {
      const printers = await firstValueFrom(this.printerService.getPrinters().pipe(timeout(8000)));
      if (!Array.isArray(printers) || printers.some(printer => typeof printer?.name !== 'string' || !printer.name.trim())) {
        this.reportFailure({ stage: 'discovery', reason: 'invalid_list' });
        this.diagnosis = { tone: 'danger', text: 'El instalador respondió con una lista de impresoras inválida.' };
        return;
      }

      this.printers = printers;
      if (printers.length === 0) {
        this.reportFailure({ stage: 'discovery', reason: 'no_printers' });
        this.diagnosis = { tone: 'warning', text: 'El Instalador RestoApp está conectado, pero no detectó impresoras en esta computadora.' };
        return;
      }

      this.selectedPrinter = printers.find(printer => printer.name === previousPrinter)?.name
        ?? (printers.length === 1 ? printers[0].name : printers.find(printer => printer.isDefault)?.name)
        ?? '';
      this.diagnosis = {
        tone: 'success',
        text: `Instalador RestoApp conectado. Impresoras detectadas: ${printers.length}. Elegí tu ticketera en la lista.`,
      };
    } catch (error) {
      this.reportHttpFailure('discovery', error);
      this.diagnosis = this.getErrorFeedback('Printers', error);
    } finally {
      this.checking = false;
    }
  }

  async printTicket(): Promise<void> {
    const order = this.order;
    const printerName = this.selectedPrinter;
    if (this.checking || this.printing || this.reporting || !order?.id || !this.printers.some(printer => printer.name === printerName)) return;

    this.printing = true;
    this.printResult = null;
    this.supportReport = null;

    try {
      const response = await firstValueFrom(this.printerService.postTicket({ printerName, order }).pipe(timeout(20000)));
      this.printResult = {
        tone: 'success',
        text: `El instalador recibió el ticket para «${printerName}» (HTTP ${response.status}). Si no salió papel, revisá la cola de impresión de esa ticketera.`,
      };
    } catch (error) {
      this.reportHttpFailure('printing', error);
      this.printResult = this.getErrorFeedback('PrintOrder', error);
    } finally {
      this.printing = false;
    }
  }

  async reportMissingPaper(): Promise<void> {
    if (this.reporting || this.printResult?.tone !== 'success' || this.supportReport?.tone === 'success') return;

    this.reporting = true;
    try {
      await firstValueFrom(this.printerService.reportFailure({
        stage: 'printing',
        reason: 'paper_not_printed',
      }).pipe(timeout(5000)));
      this.supportReport = { tone: 'success', text: 'Aviso enviado a soporte.' };
    } catch {
      this.supportReport = { tone: 'danger', text: 'No se pudo enviar el aviso. Volvé a intentar.' };
    } finally {
      this.reporting = false;
    }
  }

  private reportHttpFailure(stage: PrintingStage, error: unknown): void {
    if (error instanceof TimeoutError) {
      this.reportFailure({ stage, reason: 'timeout' });
    } else if (error instanceof HttpErrorResponse && error.status > 0) {
      this.reportFailure({ stage, reason: 'http_error', httpStatus: error.status });
    } else {
      const reason = error instanceof HttpErrorResponse ? 'unreachable' : 'unexpected';
      this.reportFailure({ stage, reason });
    }
  }

  private reportFailure(failure: PrintingFailure): void {
    this.printerService.reportFailure(failure).pipe(timeout(5000)).subscribe({ error: () => {} });
  }

  private getErrorFeedback(action: 'Printers' | 'PrintOrder', error: unknown): Feedback {
    if (error instanceof TimeoutError) {
      const text = action === 'PrintOrder'
        ? 'No llegó la confirmación del envío. Revisá si el ticket salió o quedó en la cola antes de volver a imprimir.'
        : 'El Instalador RestoApp tardó demasiado en responder. Abrilo y repetí el diagnóstico.';
      return { tone: 'warning', text: `${text} (${action}: tiempo agotado)` };
    }

    if (error instanceof HttpErrorResponse && error.status === 0) {
      return {
        tone: 'danger',
        text: `La app no pudo comunicarse con el Instalador RestoApp. Comprobá que esté abierto y que el navegador tenga permiso para conectarse a esta computadora. (${action}: sin respuesta HTTP)`,
      };
    }

    const code = error instanceof HttpErrorResponse ? `: HTTP ${error.status}` : '';
    return { tone: 'danger', text: `El instalador no pudo completar la solicitud. (${action}${code})` };
  }
}
