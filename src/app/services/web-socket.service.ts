import { Injectable, NgZone } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { environment } from '@environment/environment';
import { BehaviorSubject, firstValueFrom, ReplaySubject } from 'rxjs';

@Injectable()
export class WebSocketService {
  private readonly incoming = new ReplaySubject<{ type: number; body: unknown }>(1);
  private readonly connected = new BehaviorSubject(false);
  private socket?: WebSocket;
  private reconnectTimer?: number;
  private active = false;
  private connecting = false;

  readonly messages = this.incoming.asObservable();
  readonly connected$ = this.connected.asObservable();

  constructor(private auth: AuthService, private zone: NgZone) {}

  async connect(): Promise<void> {
    this.active = true;
    if (this.socket || this.connecting) return;
    window.clearTimeout(this.reconnectTimer);
    this.connecting = true;

    try {
      const token = await firstValueFrom(this.auth.getAccessTokenSilently());
      if (!this.active) return;

      const endpoint = new URL('/api/GetAllOrdersActives', environment.websocketUrl);
      endpoint.searchParams.set('token', token);
      const socket = new WebSocket(endpoint);
      this.socket = socket;

      socket.onopen = () => this.zone.run(() => this.connected.next(true));
      socket.onclose = () => this.zone.run(() => {
        this.socket = undefined;
        this.connected.next(false);
        this.scheduleReconnect();
      });
      socket.onmessage = event => this.zone.run(() => {
        try {
          const message = JSON.parse(event.data);
          if (message && typeof message.type === 'number') this.incoming.next(message);
        } catch {
          // Ignoramos mensajes que no pertenezcan al monitor.
        }
      });
    } catch {
      this.scheduleReconnect();
    } finally {
      this.connecting = false;
    }
  }

  close(): void {
    this.active = false;
    window.clearTimeout(this.reconnectTimer);
    this.socket?.close();
  }

  private scheduleReconnect(): void {
    if (!this.active) return;
    this.reconnectTimer = window.setTimeout(() => void this.connect(), 2000);
  }
}
