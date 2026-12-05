import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';

export interface LocalPrinter {
  name: string;
  isDefault: boolean;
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
}
