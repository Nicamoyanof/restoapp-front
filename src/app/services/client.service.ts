import { HttpClient } from '@angular/common/http';
import { EventEmitter, Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class ClientService {
  private readonly clientSubject = new BehaviorSubject<any | null>(null);
  private readonly clientLoadedSubject = new BehaviorSubject(false);
  private loadingClient = false;
  readonly client$ = this.clientSubject.asObservable();
  readonly clientLoaded$ = this.clientLoadedSubject.asObservable();

  constructor(private http: HttpClient) {}

  getClient() {
    if (this.clientLoadedSubject.value || this.loadingClient) return;

    const client = localStorage.getItem('client');
    if (client) {
      try {
        const cachedClient = JSON.parse(client);
        if (cachedClient) {
          this.clientSubject.next(cachedClient);
          this.clientLoadedSubject.next(true);
          return;
        }
      } catch {
        localStorage.removeItem('client');
      }
    }

    this.loadingClient = true;
    this.http.get('/api/Client').subscribe({
      next: (c) => {
        this.clientSubject.next(c);
        if (c) localStorage.setItem('client', JSON.stringify(c));
        else localStorage.removeItem('client');
        this.loadingClient = false;
        this.clientLoadedSubject.next(true);
      },
      error: () => {
        this.clientSubject.next(null);
        this.loadingClient = false;
        this.clientLoadedSubject.next(true);
      },
    });
  }

  getClientId() {
    return this.clientSubject.value?.clientId;
  }

  updateStoreName(name: string, clientId: string) {
    let body = {
      name: name,
      clientId: clientId,
      logo: '',
      isActive: true,
    };

    return this.http.put(`/api/Client/${clientId}`, body);
  }

  clearClient() {
    this.clientSubject.next(null);
    this.clientLoadedSubject.next(false);
    this.loadingClient = false;
  }

  refreshClient() {
    this.clientLoadedSubject.next(false);
    this.getClient();
  }

  createClient(name: string) {
    return this.http.post('/api/Client', { name });
  }
}
