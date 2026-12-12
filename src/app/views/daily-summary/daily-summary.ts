import { MovementType } from '@common/movement-type.enum';

export const reportTimeZone = 'America/Argentina/Buenos_Aires';

const calendarDay = new Intl.DateTimeFormat('es-AR', {
  timeZone: reportTimeZone,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});
const clockHour = new Intl.DateTimeFormat('es-AR', {
  timeZone: reportTimeZone,
  hour: '2-digit',
  hourCycle: 'h23',
});

enum OrderStatus {
  Created,
  InProgress,
  WaitingPayment,
  Paid,
  Cancelled,
  Closed,
}

export interface SummaryOrder {
  createdAt: number;
  closedAt: number | null;
  status: OrderStatus;
  total: number;
  discount?: number;
  tip?: number;
  paymentMethod: number;
  items: { productId: number; quantity: number; isCanceled: boolean; status: number }[];
}

export interface SummaryMovement {
  createdAt: number;
  movementType: MovementType;
  qtyBase: number;
  unitCost: number | null;
}

export interface SummaryPaymentMethod {
  paymentMethodId: number;
  name: string;
}

export interface SummaryProduct {
  productId: number;
  name: string;
}

export interface SummaryTable {
  status: number;
}

function belongsToDay(timestamp: number | null, now: number, day: string): boolean {
  return timestamp !== null && timestamp > 0 && timestamp <= now && calendarDay.format(timestamp) === day;
}

function toCents(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100);
}

export function summarizeOrders(
  orders: SummaryOrder[],
  paymentMethods: SummaryPaymentMethod[],
  products: SummaryProduct[],
  now: number,
) {
  const day = calendarDay.format(now);
  const paymentNames = new Map(paymentMethods.map(method => [method.paymentMethodId, method.name]));
  const productNames = new Map(products.map(product => [product.productId, product.name]));
  const payments = new Map<number, { id: number; name: string; orders: number; cents: number }>();
  const hours = new Map<string, { hour: string; orders: number; cents: number }>();
  const soldProducts = new Map<number, { id: number; name: string; quantity: number }>();

  let newOrders = 0;
  let cancelledOrders = 0;
  let closedOrders = 0;
  let activeOrders = 0;
  let awaitingPayment = 0;
  let kitchenItems = 0;
  let salesCents = 0;
  let discountCents = 0;
  let tipCents = 0;

  for (const order of orders) {
    const { createdAt, closedAt, status, paymentMethod, items } = order;

    if (belongsToDay(createdAt, now, day)) newOrders++;
    if (status === OrderStatus.WaitingPayment) awaitingPayment++;
    if (status === OrderStatus.Created || status === OrderStatus.InProgress || status === OrderStatus.WaitingPayment) {
      activeOrders++;
      kitchenItems += items.filter(item => !item.isCanceled && (item.status === 0 || item.status === 1)).length;
    }
    if (closedAt === null || !belongsToDay(closedAt, now, day)) continue;
    if (status === OrderStatus.Cancelled) cancelledOrders++;
    if (status !== OrderStatus.Closed && status !== OrderStatus.Paid) continue;

    const grossCents = toCents(order.total);
    const discount = Math.min(100, Math.max(0, order.discount ?? 0));
    const netCents = Math.round(grossCents * (100 - discount) / 100);
    closedOrders++;
    salesCents += netCents;
    discountCents += grossCents - netCents;
    tipCents += toCents(order.tip ?? 0);

    const payment = payments.get(paymentMethod) ?? {
      id: paymentMethod,
      name: paymentNames.get(paymentMethod) ?? (paymentMethod > 0 ? `Método #${paymentMethod}` : 'Sin método informado'),
      orders: 0,
      cents: 0,
    };
    payment.orders++;
    payment.cents += netCents;
    payments.set(paymentMethod, payment);

    const hour = clockHour.format(closedAt);
    const hourlySales = hours.get(hour) ?? { hour, orders: 0, cents: 0 };
    hourlySales.orders++;
    hourlySales.cents += netCents;
    hours.set(hour, hourlySales);

    for (const item of items) {
      if (item.isCanceled) continue;
      const product = soldProducts.get(item.productId) ?? {
        id: item.productId,
        name: productNames.get(item.productId) ?? `Producto #${item.productId}`,
        quantity: 0,
      };
      product.quantity += item.quantity;
      soldProducts.set(item.productId, product);
    }
  }

  return {
    newOrders,
    cancelledOrders,
    closedOrders,
    activeOrders,
    awaitingPayment,
    kitchenItems,
    salesCents,
    discountCents,
    tipCents,
    averageCents: closedOrders ? Math.round(salesCents / closedOrders) : null,
    payments: [...payments.values()].sort((a, b) => b.cents - a.cents),
    hours: [...hours.values()].sort((a, b) => a.hour.localeCompare(b.hour)),
    topProducts: [...soldProducts.values()].sort((a, b) => b.quantity - a.quantity || a.id - b.id).slice(0, 6),
  };
}

export function summarizePurchases(movements: SummaryMovement[], now: number) {
  const day = calendarDay.format(now);
  const purchases = movements.filter(movement =>
    movement.movementType === MovementType.PURCHASE && belongsToDay(movement.createdAt * 1000, now, day)
  );

  return {
    count: purchases.length,
    unpriced: purchases.filter(movement => movement.unitCost === null).length,
    cents: purchases.reduce((total, movement) => total + toCents(movement.qtyBase * (movement.unitCost ?? 0)), 0),
  };
}

export function summarizeTables(tables: SummaryTable[]) {
  const statuses = ['Libres', 'Reservadas', 'Ocupadas', 'Esperando pago', 'Pagadas y ocupadas', 'Fuera de servicio'];
  return statuses.map((label, status) => ({
    label,
    count: tables.filter(table => table.status === status).length,
  }));
}
