import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ClientService } from '@/app/services/client.service';
import { OrdersService } from '@/app/services/orders.service';
import { ProductService } from '@/app/services/product.service';
import { RestaurantTablesService } from '@/app/services/restaurant-tables.service';

interface DashboardOrder {
  id: number;
  createdAt: number;
  type: number;
  status: number;
  tableId?: number | null;
  customerName?: string | null;
  total: number;
  items?: unknown[];
}

@Component({
  selector: 'app-dashboard',
  imports: [CommonModule, RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  restaurantName = 'tu restaurante';
  loading = true;
  ordersUnavailable = false;
  tablesUnavailable = false;
  productsUnavailable = false;
  activeOrders: DashboardOrder[] = [];
  activeOrdersCount: number | null = null;
  tables: any[] = [];
  productsCount: number | null = null;

  constructor(
    private clientService: ClientService,
    private ordersService: OrdersService,
    private tablesService: RestaurantTablesService,
    private productsService: ProductService,
  ) {}

  ngOnInit(): void {
    this.clientService.client$.subscribe((client) => {
      if (client?.name) this.restaurantName = client.name;
    });

    forkJoin({
      orders: this.ordersService.getOrdersActives().pipe(catchError(() => of(null))),
      tables: this.tablesService.getTables().pipe(catchError(() => of(null))),
      products: this.productsService.getProducts().pipe(catchError(() => of(null))),
    }).subscribe(({ orders, tables, products }) => {
      this.ordersUnavailable = orders === null;
      this.tablesUnavailable = tables === null;
      this.productsUnavailable = products === null;
      const allActiveOrders = Array.isArray(orders) ? (orders as DashboardOrder[]) : [];
      this.activeOrdersCount = orders === null ? null : allActiveOrders.length;
      this.activeOrders = allActiveOrders
        .filter((order) => order.status !== 4 && order.status !== 5)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 5);
      this.tables = Array.isArray(tables) ? tables : [];
      this.productsCount = Array.isArray(products) ? products.length : null;
      this.loading = false;
    });
  }

  get freeTablesCount(): number {
    return this.tables.filter((table) => Number(table.status) === 0).length;
  }

  orderType(type: number): string {
    return ['En el salón', 'Para retirar', 'Delivery'][type] ?? 'Pedido';
  }

  orderStatus(status: number): string {
    return ['Pendiente', 'En preparación', 'Esperando pago', 'Pagado'][status] ?? 'Activo';
  }

  orderContext(order: DashboardOrder): string {
    if (order.tableId != null) {
      const table = this.tables.find((item) => String(item.id) === String(order.tableId));
      return table ? `Mesa ${table.number}` : this.orderType(order.type);
    }
    return order.customerName || this.orderType(order.type);
  }

  orderTime(timestamp: number): string {
    return new Intl.DateTimeFormat('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      maximumFractionDigits: 0,
    }).format(amount || 0);
  }
}
