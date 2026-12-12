import { Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { KitchenItem, KitchenStatusChange } from '../../kitchen.types';

interface KitchenTicket {
  orderId: number;
  tableNumber: number | null;
  items: KitchenItem[];
  oldestItem: KitchenItem;
}

@Component({
  selector: 'app-kitchen-board',
  templateUrl: './kitchen-board.component.html',
  styleUrl: './kitchen-board.component.scss',
})
export class KitchenBoardComponent {
  readonly items = input.required<KitchenItem[]>();
  readonly pendingKeys = input.required<Set<string>>();
  readonly changeStatus = output<KitchenStatusChange>();
  readonly filter = signal<'active' | 'delivered'>('active');

  private readonly now = signal(Date.now());
  readonly openCount = computed(() => this.items().filter(item => item.status !== 2).length);
  readonly deliveredCount = computed(() => this.items().length - this.openCount());
  readonly tickets = computed(() => {
    const byOrder = new Map<number, KitchenTicket>();
    const delivered = this.filter() === 'delivered';

    for (const item of this.items()) {
      if ((item.status === 2) !== delivered) continue;
      const ticket = byOrder.get(item.orderId);
      if (ticket) {
        ticket.items.push(item);
      } else {
        byOrder.set(item.orderId, {
          orderId: item.orderId,
          tableNumber: item.tableNumber,
          items: [item],
          oldestItem: item,
        });
      }
    }

    return [...byOrder.values()];
  });

  constructor() {
    interval(15000).pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(() => this.now.set(Date.now()));
  }

  elapsedMinutes(item: KitchenItem): number {
    return Math.max(0, Math.floor((this.now() - item.tsCreated) / 60000));
  }

  isOverdue(ticket: KitchenTicket): boolean {
    return ticket.items.some(item => item.status === 0 && item.alertTime > 0 && this.elapsedMinutes(item) >= item.alertTime);
  }

  advance(item: KitchenItem): void {
    if (item.status === 2) return;
    this.changeStatus.emit({
      order: item.orderId,
      item: item.itemId,
      newStatus: item.status === 0 ? 1 : 2,
    });
  }
}
