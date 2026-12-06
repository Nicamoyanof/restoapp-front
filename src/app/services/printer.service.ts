import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';

export interface LocalPrinter {
  name: string;
  isDefault: boolean;
}

export type PrintingStage = 'discovery' | 'printing';
export type PrintingFailureReason =
  | 'no_printers' | 'invalid_list' | 'unreachable' | 'timeout' | 'http_error' | 'unexpected' | 'paper_not_printed';

export interface PrintingFailure {
  stage: PrintingStage;
  reason: PrintingFailureReason;
  httpStatus?: number;
}

export interface PrintingIncident extends PrintingFailure {
  occurredAt: string;
  clientId: number;
  clientName: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class PrinterService {
  private readonly installerUrl = 'http://localhost:4100/api/InstaladorRestoApp';

  constructor(private http: HttpClient) {}

  getPrinters() {
    return this.http.get<LocalPrinter[]>(
      `${this.installerUrl}/Printers?ngsw-bypass=true`,
    );
  }
  postTicket(body: { printerName: string; order: { id: number } }) {
    return this.http.post(
      `${this.installerUrl}/PrintOrder`,
      body,
      { observe: 'response', responseType: 'text' },
    );
  }

  reportFailure(failure: PrintingFailure) {
    return this.http.post<void>('/api/PrintingDiagnostics', failure);
  }

  getRecentFailures(clientId: number | null) {
    const params = { 'ngsw-bypass': 'true', includeScope: true };
    return this.http.get<{ canViewAll: boolean; incidents: PrintingIncident[] }>('/api/PrintingDiagnostics', {
      params: clientId ? { ...params, clientId } : params,
    });
  }
}
