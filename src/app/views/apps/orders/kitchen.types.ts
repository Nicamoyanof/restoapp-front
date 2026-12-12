export type KitchenStatus = 0 | 1 | 2;

export interface KitchenItem {
  key: string;
  itemId: number;
  orderId: number;
  tableNumber: number | null;
  kitchenId: number | null;
  kitchenName: string | null;
  product: string;
  quantity: number;
  notes?: string | null;
  tsCreated: number;
  status: KitchenStatus;
  alertTime: number;
}

export interface KitchenStatusChange {
  order: number;
  item: number;
  newStatus: 1 | 2;
}
