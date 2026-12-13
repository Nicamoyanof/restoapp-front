import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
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
  SummaryPeriod,
  SummaryProduct,
  SummaryTable,
  reportDateKey,
  reportTimeZone,
  summarizeOrders,
  summarizePurchases,
  summarizeTables,
} from './daily-summary';

interface SummaryData {
  orders: SummaryOrder[] | null;
  payments: SummaryPaymentMethod[] | null;
  products: SummaryProduct[] | null;
  movements: SummaryMovement[] | null;
}

@Component({
  selector: 'app-daily-summary',
  imports: [CurrencyPipe, DecimalPipe, FormsModule],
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
  private readonly monthFormat = new Intl.DateTimeFormat('es-AR', {
    month: 'long',
    year: 'numeric',
    timeZone: reportTimeZone,
  });
  private readonly timeFormat = new Intl.DateTimeFormat('es-AR', {
    timeZone: reportTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  private snapshot: SummaryData | null = null;
  private snapshotTime = Date.now();
  private firstDataYear = 0;

  readonly months = new Array(12).fill(null).map((_, index) => {
    const name = new Intl.DateTimeFormat('es-AR', { month: 'long', timeZone: 'UTC' })
      .format(Date.UTC(2000, index));
    return { value: String(index + 1).padStart(2, '0'), name };
  });

  restaurantName = '';
  today = reportDateKey(this.snapshotTime);
  selectedDate = this.today;
  periodMode: SummaryPeriod['mode'] = 'day';
  years = [this.selectedYear];
  reportDate = this.dateFormat.format(this.snapshotTime);
  consultedAt = '';
  loading = true;
  orders: ReturnType<typeof summarizeOrders> | null = null;
  purchases: ReturnType<typeof summarizePurchases> | null = null;
  tables: ReturnType<typeof summarizeTables> | null = null;
  peakCents = 0;

  get selectedYear(): string {
    return this.selectedDate.slice(0, 4);
  }

  get selectedMonth(): string {
    return this.selectedDate.slice(5, 7);
  }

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
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ tables, ...snapshot }) => {
      this.snapshotTime = Date.now();
      this.snapshot = snapshot;
      this.today = reportDateKey(this.snapshotTime);
      this.firstDataYear = this.findFirstDataYear(snapshot);
      this.consultedAt = this.timeFormat.format(this.snapshotTime);
      this.tables = tables !== null ? summarizeTables(tables) : null;
      this.updateReport();
      this.loading = false;
    });
  }

  selectPeriod(mode: SummaryPeriod['mode']): void {
    if (this.periodMode === mode) return;
    this.periodMode = mode;
    this.updateReport();
  }

  selectDate(input: HTMLInputElement): void {
    if (!input.value || !input.validity.valid || !/^\d{4}-\d{2}-\d{2}$/.test(input.value)) {
      input.value = this.selectedDate;
      return;
    }
    this.selectedDate = input.value;
    this.updateReport();
  }

  selectMonth(month: string, year: string): void {
    const currentMonth = this.today.slice(0, 7);
    const monthKey = `${year}-${month}` <= currentMonth ? `${year}-${month}` : currentMonth;
    if (monthKey === this.selectedDate.slice(0, 7)) return;
    this.selectedDate = `${monthKey}-01`;
    this.updateReport();
  }

  isFutureMonth(month: string): boolean {
    return `${this.selectedYear}-${month}` > this.today.slice(0, 7);
  }

  private updateReport(): void {
    const endYear = Number(this.today.slice(0, 4));
    const firstYear = Math.min(Number(this.selectedYear), this.firstDataYear || endYear);
    this.years = Array.from({ length: endYear - firstYear + 1 }, (_, index) => String(endYear - index));

    const date = Date.parse(`${this.selectedDate}T12:00:00Z`);
    const monthly = this.periodMode === 'month';
    this.reportDate = (monthly ? this.monthFormat : this.dateFormat).format(date);
    if (!this.snapshot) return;

    const period: SummaryPeriod = {
      mode: this.periodMode,
      value: monthly ? this.selectedDate.slice(0, 7) : this.selectedDate,
    };
    const { orders, payments, products, movements } = this.snapshot;
    this.orders = orders ? summarizeOrders(orders, payments ?? [], products ?? [], period, this.snapshotTime) : null;
    this.peakCents = Math.max(0, ...(this.orders?.salesTimeline.map(slot => slot.cents) ?? []));
    this.purchases = movements ? summarizePurchases(movements, period, this.snapshotTime) : null;
  }

  private findFirstDataYear({ orders, movements }: SummaryData): number {
    let firstTimestamp = this.snapshotTime;
    for (const { createdAt, closedAt } of orders ?? []) {
      if (createdAt > 0) firstTimestamp = Math.min(firstTimestamp, createdAt);
      if (closedAt && closedAt > 0) firstTimestamp = Math.min(firstTimestamp, closedAt);
    }
    for (const { createdAt } of movements ?? []) {
      if (createdAt > 0) firstTimestamp = Math.min(firstTimestamp, createdAt * 1000);
    }
    return Number(reportDateKey(firstTimestamp).slice(0, 4));
  }

  private readList<T>(request: Observable<unknown>): Observable<T[] | null> {
    return request.pipe(
      timeout(30000),
      map(response => Array.isArray(response) ? response as T[] : null),
      catchError(() => of(null)),
    );
  }
}
