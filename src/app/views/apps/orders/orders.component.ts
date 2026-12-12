import { AsyncPipe } from '@angular/common';
import { Component, DestroyRef, OnDestroy, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, map, Observable, of, timeout } from 'rxjs';
import { KitchenService } from '@/app/services/kitchen.service';
import { OrdersService } from '@/app/services/orders.service';
import { ProductService } from '@/app/services/product.service';
import { RestaurantTablesService } from '@/app/services/restaurant-tables.service';
import { WebSocketService } from '@/app/services/web-socket.service';
import { KitchenBoardComponent } from './components/kitchen-board/kitchen-board.component';
import { OrdersStatusComponent } from './components/orders-status/orders-status.component';
import { OrdersSummaryComponent } from './components/orders-summary/orders-summary.component';
import { KitchenItem, KitchenStatus, KitchenStatusChange } from './kitchen.types';

interface ActiveOrder {
  id: number;
  tableId: number | null;
  items: ActiveItem[];
}

interface ActiveItem {
  id: number;
  productId: number;
  kitchenId?: number | null;
  tsCreated: number;
  quantity: number;
  notes?: string | null;
  isCanceled: boolean;
  status: number;
}

@Component({
  selector: 'app-orders',
  imports: [AsyncPipe, RouterLink, KitchenBoardComponent, OrdersStatusComponent, OrdersSummaryComponent],
  providers: [WebSocketService],
  templateUrl: './orders.component.html',
  styleUrl: './orders.component.scss',
})
export class OrdersComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ordersService = inject(OrdersService);
  private readonly productService = inject(ProductService);
  private readonly tableService = inject(RestaurantTablesService);
  private readonly kitchenService = inject(KitchenService);
  private readonly socket = inject(WebSocketService);

  readonly version = inject(ActivatedRoute).snapshot.data['kitchenVersion'] === 2 ? 2 : 1;
  readonly connected$ = this.socket.connected$;
  readonly orderStatusData = [
    { id: 1, icon: 'assets/images/food-icon/i-2.png', count: 0, title: 'Total de ítems' },
    { id: 2, icon: 'assets/images/food-icon/i-4.png', count: 0, title: 'En preparación' },
    { id: 3, icon: 'assets/images/food-icon/i-8.png', count: 0, title: 'Pendientes' },
    { id: 4, icon: 'assets/images/food-icon/i-9.png', count: 0, title: 'Entregados' },
  ];
  private readonly statusByFilter = new Map<number, KitchenStatus>([[2, 1], [3, 0], [4, 2]]);
  private products = new Map<number, string>();
  private tables = new Map<number, number>();
  private kitchens = new Map<number, { name: string; alertTime: number }>();
  private activeOrders: ActiveOrder[] = [];
  private selectedFilters: number[] = [];
  private latestSnapshot = 0;

  items: KitchenItem[] = [];
  visibleItems: KitchenItem[] = [];
  pendingKeys = new Set<string>();
  loading = true;
  loadError = '';
  actionMessage = '';

  ngOnInit(): void {
    this.socket.messages.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(message => {
      if (message.type !== 1 || !Array.isArray(message.body)) return;
      this.latestSnapshot++;
      this.activeOrders = message.body;
      this.loadError = '';
      this.rebuildItems();
    });
    this.load();
  }

  load(): void {
    this.loading = true;
    this.loadError = '';
    const initialSnapshot = this.latestSnapshot;

    forkJoin({
      orders: this.readList<ActiveOrder>(this.ordersService.getOrdersActives()),
      products: this.readList<{ productId: number; name: string }>(this.productService.getProducts()),
      tables: this.readList<{ id: number; number: number }>(this.tableService.getTables()),
      kitchens: this.readList<{ kitchenId: number; name: string; alertTime: number }>(this.kitchenService.getKitchens()),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ orders, products, tables, kitchens }) => {
      if (products) this.products = new Map(products.map(product => [product.productId, product.name]));
      if (tables) this.tables = new Map(tables.map(table => [table.id, table.number]));
      if (kitchens) this.kitchens = new Map(kitchens.map(kitchen => [kitchen.kitchenId, kitchen]));
      if (orders && initialSnapshot === this.latestSnapshot) this.activeOrders = orders;
      if (!orders && !this.latestSnapshot && !this.activeOrders.length) {
        this.loadError = 'No pudimos cargar los pedidos de cocina.';
      }
      this.rebuildItems();
      this.loading = false;
      void this.socket.connect();
    });
  }

  onStatusChange(filters: number[]): void {
    this.selectedFilters = [...filters];
    this.applyStatusFilter();
  }

  onChangeStatus({ order, item, newStatus }: KitchenStatusChange): void {
    const key = `${order}-${item}`;
    const current = this.items.find(row => row.key === key);
    if (!current || current.status + 1 !== newStatus || this.pendingKeys.has(key)) return;

    this.pendingKeys = new Set([...this.pendingKeys, key]);
    this.actionMessage = '';
    const operation = newStatus === 1
      ? this.ordersService.markPreparingItemFromOrder(order, item)
      : this.ordersService.markReadyItemFromOrder(order, item);

    operation.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.pendingKeys = new Set([...this.pendingKeys].filter(pending => pending !== key));
    })).subscribe({
      next: response => {
        if (response && 'offlineQueued' in response) {
          this.actionMessage = 'Cambio pendiente de envío. Se enviará al volver la conexión.';
          return;
        }
        const row = this.activeOrders.find(active => active.id === order)?.items.find(detail => detail.id === item);
        if (row && row.status < newStatus) {
          row.status = newStatus;
          this.rebuildItems();
        }
      },
      error: () => {
        this.actionMessage = 'No se pudo cambiar el estado del ítem. Volvé a intentar.';
      },
    });
  }

  ngOnDestroy(): void {
    this.socket.close();
  }

  private applyStatusFilter(): void {
    const statuses = new Set(this.selectedFilters.map(id => this.statusByFilter.get(id)));
    this.visibleItems = statuses.size ? this.items.filter(item => statuses.has(item.status)) : this.items;
  }

  private rebuildItems(): void {
    this.items = this.activeOrders.flatMap(order =>
      (order.items ?? [])
        .filter(item => !item.isCanceled && item.status >= 0 && item.status <= 2)
        .map(item => {
          const kitchen = this.kitchens.get(item.kitchenId ?? 0);
          return {
            key: `${order.id}-${item.id}`,
            itemId: item.id,
            orderId: order.id,
            tableNumber: this.tables.get(order.tableId ?? 0) ?? null,
            kitchenId: item.kitchenId ?? null,
            kitchenName: kitchen?.name ?? null,
            product: this.products.get(item.productId) ?? `Producto #${item.productId}`,
            quantity: item.quantity,
            notes: item.notes,
            tsCreated: item.tsCreated,
            status: item.status as KitchenStatus,
            alertTime: kitchen?.alertTime ?? 0,
          };
        }),
    ).sort((a, b) => Number(a.status === 2) - Number(b.status === 2) || a.tsCreated - b.tsCreated);

    for (const status of this.orderStatusData) {
      const itemStatus = this.statusByFilter.get(status.id);
      status.count = itemStatus === undefined ? this.items.length : this.items.filter(item => item.status === itemStatus).length;
    }
    this.applyStatusFilter();
  }

  private readList<T>(request: Observable<unknown>): Observable<T[] | null> {
    return request.pipe(
      timeout(15000),
      map(response => Array.isArray(response) ? response as T[] : null),
      catchError(() => of(null)),
    );
  }
}
