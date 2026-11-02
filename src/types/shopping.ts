export type ShoppingItemStatus = 'pending' | 'in_cart' | 'bought';

export interface ShoppingPurchaseRecord {
  boughtAt: Date;
  boughtBy: string;
  quantity: number;
}

export interface ShoppingItem {
  id: string;
  houseId: string;
  name: string;
  quantity: number;
  notes: string | null;
  status: ShoppingItemStatus;
  addedBy: string;
  addedAt: Date;
  lastChangedBy: string;
  lastChangedAt: Date;
  boughtAt: Date | null;
  lastBoughtAt?: Date | null;
  lastBoughtBy?: string | null;
  purchaseHistory?: ShoppingPurchaseRecord[];
  version?: number;
}

export interface ShoppingHistoryEntry {
  key: string;
  item: ShoppingItem;
  boughtAt: Date;
  boughtBy: string;
  quantity: number;
}
