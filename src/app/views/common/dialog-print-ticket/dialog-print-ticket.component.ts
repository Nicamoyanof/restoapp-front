import { LocalPrinter, PrinterService } from '@/app/services/printer.service';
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
        this.diagnosis = { tone: 'danger', text: 'El instalador respondió con una lista de impresoras inválida.' };
        return;
      }

      this.printers = printers;
      if (printers.length === 0) {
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
      this.diagnosis = this.getErrorFeedback('Printers', error);
    } finally {
      this.checking = false;
    }
  }

  async printTicket(): Promise<void> {
    const order = this.order;
    const printerName = this.selectedPrinter;
    if (this.checking || this.printing || !order?.id || !this.printers.some(printer => printer.name === printerName)) return;

    this.printing = true;
    this.printResult = null;

    try {
      const response = await firstValueFrom(this.printerService.postTicket({ printerName, order }).pipe(timeout(20000)));
      this.printResult = {
        tone: 'success',
        text: `El instalador recibió el ticket para «${printerName}» (HTTP ${response.status}). Si no salió papel, revisá la cola de impresión de esa ticketera.`,
      };
    } catch (error) {
      this.printResult = this.getErrorFeedback('PrintOrder', error);
    } finally {
      this.printing = false;
    }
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
