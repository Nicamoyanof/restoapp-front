import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, forkJoin, map, of, timeout } from 'rxjs';
import { ClientService } from '@/app/services/client.service';
import { OrdersService } from '@/app/services/orders.service';
import { PaymentMethodService } from '@/app/services/payment-method.service';
import { ProductService } from '@/app/services/product.service';
import { RestaurantTablesService } from '@/app/services/restaurant-tables.service';
import { StockMovementService } from '@/app/services/stock-movement.service';
import {
  SummaryMovement,
  SummaryOrder,
  SummaryPaymentMethod,
  SummaryProduct,
  SummaryTable,
  reportTimeZone,
  summarizeOrders,
  summarizePurchases,
  summarizeTables,
} from './daily-summary';

@Component({
  selector: 'app-daily-summary',
  imports: [CurrencyPipe, DecimalPipe],
  templateUrl: './daily-summary.component.html',
  styleUrl: './daily-summary.component.scss',
})
export class DailySummaryComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly clientService = inject(ClientService);
  private readonly ordersService = inject(OrdersService);
  private readonly paymentsService = inject(PaymentMethodService);
  private readonly productService = inject(ProductService);
  private readonly stockService = inject(StockMovementService);
  private readonly tableService = inject(RestaurantTablesService);
  private readonly dateFormat = new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'full',
    timeZone: reportTimeZone,
  });
  private readonly timeFormat = new Intl.DateTimeFormat('es-AR', {
    timeZone: reportTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  restaurantName = '';
  reportDate = this.dateFormat.format(Date.now());
  consultedAt = '';
  loading = true;
  orders: ReturnType<typeof summarizeOrders> | null = null;
  purchases: ReturnType<typeof summarizePurchases> | null = null;
  tables: ReturnType<typeof summarizeTables> | null = null;
  peakCents = 0;

  ngOnInit(): void {
    this.clientService.client$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(client => {
      this.restaurantName = client?.name ?? '';
    });
    this.load();
  }

  load(): void {
    this.loading = true;
    forkJoin({
      orders: this.readList<SummaryOrder>(this.ordersService.getOrders()),
      payments: this.readList<SummaryPaymentMethod>(this.paymentsService.getPaymentMethods()),
      products: this.readList<SummaryProduct>(this.productService.getProducts()),
      movements: this.readList<SummaryMovement>(this.stockService.getStockMovements()),
      tables: this.readList<SummaryTable>(this.tableService.getTables()),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ orders, payments, products, movements, tables }) => {
      const now = Date.now();
      this.reportDate = this.dateFormat.format(now);
      this.consultedAt = this.timeFormat.format(now);
      this.orders = orders !== null ? summarizeOrders(orders, payments ?? [], products ?? [], now) : null;
      this.peakCents = Math.max(0, ...(this.orders?.hours.map(hour => hour.cents) ?? []));
      this.purchases = movements !== null ? summarizePurchases(movements, now) : null;
      this.tables = tables !== null ? summarizeTables(tables) : null;
      this.loading = false;
    });
  }

  private readList<T>(request: Observable<unknown>): Observable<T[] | null> {
    return request.pipe(
      timeout(30000),
      map(response => Array.isArray(response) ? response as T[] : null),
      catchError(() => of(null)),
    );
  }
}
