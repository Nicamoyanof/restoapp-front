import { MovementType } from '@common/movement-type.enum';
import { getOrderPaymentAmounts } from '@common/order-payment';

export const reportTimeZone = 'America/Argentina/Buenos_Aires';

const calendarDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: reportTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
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

export type SummaryPeriod = { mode: 'day' | 'month'; value: string };

export function reportDateKey(timestamp: number): string {
  const parts = calendarDay.formatToParts(timestamp);
  const year = parts.find(part => part.type === 'year')?.value;
  const month = parts.find(part => part.type === 'month')?.value;
  const day = parts.find(part => part.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

function dateKeyBefore(timestamp: number | null, now: number): string {
  return typeof timestamp === 'number' && timestamp > 0 && timestamp <= now ? reportDateKey(timestamp) : '';
}

function toCents(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100);
}

export function summarizeOrders(
  orders: SummaryOrder[],
  paymentMethods: SummaryPaymentMethod[],
  products: SummaryProduct[],
  period: SummaryPeriod,
  now: number,
) {
  const paymentNames = new Map(paymentMethods.map(method => [method.paymentMethodId, method.name]));
  const productNames = new Map(products.map(product => [product.productId, product.name]));
  const payments = new Map<number, { id: number; name: string; orders: number; cents: number }>();
  const salesTimeline = new Map<string, number>();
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

    if (dateKeyBefore(createdAt, now).startsWith(period.value)) newOrders++;
    if (status === OrderStatus.WaitingPayment) awaitingPayment++;
    if (status === OrderStatus.Created || status === OrderStatus.InProgress || status === OrderStatus.WaitingPayment) {
      activeOrders++;
      kitchenItems += items.filter(item => !item.isCanceled && (item.status === 0 || item.status === 1)).length;
    }
    const closedDate = dateKeyBefore(closedAt, now);
    if (closedAt === null || !closedDate.startsWith(period.value)) continue;
    if (status === OrderStatus.Cancelled) cancelledOrders++;
    if (status !== OrderStatus.Closed && status !== OrderStatus.Paid) continue;

    const amounts = getOrderPaymentAmounts(order.total, order.discount);
    const netCents = amounts.totalCents;
    closedOrders++;
    salesCents += netCents;
    discountCents += amounts.discountCents;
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

    const slot = period.mode === 'month' ? closedDate : `${clockHour.format(closedAt)}:00`;
    salesTimeline.set(slot, (salesTimeline.get(slot) ?? 0) + netCents);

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
    salesTimeline: [...salesTimeline.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, cents]) => ({
      key,
      label: period.mode === 'month' ? `${key.slice(8, 10)}/${key.slice(5, 7)}` : key,
      cents,
    })),
    topProducts: [...soldProducts.values()].sort((a, b) => b.quantity - a.quantity || a.id - b.id).slice(0, 6),
  };
}

export function summarizePurchases(movements: SummaryMovement[], period: SummaryPeriod, now: number) {
  const purchases = movements.filter(movement =>
    movement.movementType === MovementType.PURCHASE && dateKeyBefore(movement.createdAt * 1000, now).startsWith(period.value)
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
