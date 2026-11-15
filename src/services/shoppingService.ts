import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/config/firebase';
import {
  ShoppingHistoryEntry,
  ShoppingItem,
  ShoppingItemStatus,
  ShoppingPurchaseRecord,
} from '@/types/shopping';
import { verifyMembership } from '@/services/houseService';

const SHOPPING_COLLECTION = 'shopping_items';

/** Converte Timestamp do Firestore para Date */
const toDate = (ts: unknown): Date => {
  if (!ts) return new Date();
  if (ts instanceof Timestamp) return ts.toDate();
  if (ts instanceof Date) return ts;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    return (ts as { toDate: () => Date }).toDate();
  }
  return new Date(ts as string | number);
};

const parsePurchaseHistory = (raw: unknown): ShoppingPurchaseRecord[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => {
      const rec = entry as Record<string, unknown>;
      return {
        boughtAt: toDate(rec.boughtAt),
        boughtBy: (rec.boughtBy as string) || '',
        quantity: Number(rec.quantity) || 1,
      };
    });
};

/** Converte documento Firestore para ShoppingItem tipado */
const docToShoppingItem = (id: string, data: Record<string, unknown>): ShoppingItem => ({
  id,
  houseId: data.houseId as string,
  name: data.name as string,
  quantity: Number(data.quantity) || 1,
  notes: (data.notes as string) || null,
  status: (data.status as ShoppingItemStatus) || 'pending',
  addedBy: data.addedBy as string,
  addedAt: toDate(data.addedAt),
  lastChangedBy: (data.lastChangedBy as string) || (data.addedBy as string),
  lastChangedAt: toDate(data.lastChangedAt || data.addedAt),
  boughtAt: data.boughtAt ? toDate(data.boughtAt) : null,
  lastBoughtAt: data.lastBoughtAt
    ? toDate(data.lastBoughtAt)
    : data.boughtAt
      ? toDate(data.boughtAt)
      : null,
  lastBoughtBy: (data.lastBoughtBy as string) || null,
  purchaseHistory: parsePurchaseHistory(data.purchaseHistory),
  version: typeof data.version === 'number' ? data.version : 1,
});

export interface AddItemParams {
  houseId: string;
  userId: string;
  name: string;
  quantity?: number;
  notes?: string;
  requestId?: string;
}

export interface UpdateItemParams {
  itemId: string;
  userId: string;
  name?: string;
  quantity?: number;
  notes?: string | null;
  expectedVersion?: number;
}

// ============================
// 1. Adicionar item à lista
// ============================
export const addShoppingItem = async (params: AddItemParams): Promise<ShoppingItem> => {
  const { houseId, userId, name, quantity = 1, notes, requestId } = params;

  if (!name || name.trim().length === 0) {
    throw new Error('Nome do item é obrigatório');
  }
  if (name.trim().length > 80) {
    throw new Error('Nome do item deve ter no máximo 80 caracteres');
  }
  if (quantity < 1 || !Number.isInteger(quantity)) {
    throw new Error('Quantidade deve ser um número inteiro positivo');
  }
  if (notes && notes.length > 200) {
    throw new Error('Observações devem ter no máximo 200 caracteres');
  }

  const belongs = await verifyMembership(userId, houseId);
  if (!belongs) {
    throw new Error('Você não tem permissão para adicionar itens nesta casa');
  }

  const deterministicId =
    requestId && requestId.trim() ? `${userId}_${requestId.trim()}` : undefined;
  const itemRef = deterministicId
    ? doc(db, SHOPPING_COLLECTION, deterministicId)
    : doc(collection(db, SHOPPING_COLLECTION));

  if (deterministicId) {
    // Evita item duplicado em envio repetido. Para um item que ainda não existe, as regras
    // do Firestore negam a leitura (não há casa para conferir): isso não é falta de
    // permissão para criar, então seguimos para a gravação.
    try {
      const existingSnap = await getDoc(itemRef);
      if (existingSnap.exists()) {
        return docToShoppingItem(itemRef.id, existingSnap.data());
      }
    } catch (e) {
      if ((e as { code?: string }).code !== 'permission-denied') throw e;
    }
  }

  const now = new Date();

  const itemData = {
    id: itemRef.id,
    houseId,
    name: name.trim(),
    quantity,
    notes: notes?.trim() || null,
    status: 'pending' as ShoppingItemStatus,
    addedBy: userId,
    addedAt: serverTimestamp(),
    lastChangedBy: userId,
    lastChangedAt: serverTimestamp(),
    boughtAt: null,
    lastBoughtAt: null,
    lastBoughtBy: null,
    purchaseHistory: [],
    version: 1,
  };

  await setDoc(itemRef, itemData);

  return {
    ...itemData,
    addedAt: now,
    lastChangedAt: now,
    boughtAt: null,
    lastBoughtAt: null,
    lastBoughtBy: null,
    purchaseHistory: [],
    version: 1,
  };
};

// ============================
// 2. Consultar itens da casa
// ============================
export const getHouseShoppingItems = async (
  houseId: string,
  requestingUserId: string,
): Promise<ShoppingItem[]> => {
  const belongs = await verifyMembership(requestingUserId, houseId);
  if (!belongs) {
    throw new Error('Você não tem permissão para acessar a lista de compras');
  }

  const itemsQuery = query(collection(db, SHOPPING_COLLECTION), where('houseId', '==', houseId));

  const snapshot = await getDocs(itemsQuery);
  const items = snapshot.docs.map((d) => docToShoppingItem(d.id, d.data()));
  return items.sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
};

// ============================
// 3. Alterar status do item (atômico e preservando histórico de compras anteriores)
// ============================
export const updateShoppingItemStatus = async (
  itemId: string,
  userId: string,
  status: ShoppingItemStatus,
  options?: { expectedVersion?: number },
): Promise<ShoppingItem> => {
  const itemRef = doc(db, SHOPPING_COLLECTION, itemId);
  const snap = await getDoc(itemRef);

  if (!snap.exists()) {
    throw new Error('Item não encontrado');
  }

  const initialData = snap.data();
  const belongs = await verifyMembership(userId, initialData.houseId as string);
  if (!belongs) {
    throw new Error('Você não tem permissão para alterar este item');
  }

  const applyStatusTransition = (currentData: Record<string, unknown>) => {
    const currentVersion = typeof currentData.version === 'number' ? currentData.version : 1;
    if (options?.expectedVersion !== undefined && currentVersion !== options.expectedVersion) {
      throw new Error(
        'Este item foi alterado por outro morador. Atualize a lista e tente novamente.',
      );
    }

    // Reenvio da mesma operação é idempotente (não duplica registros históricos)
    if (currentData.status === status) {
      return null;
    }

    const now = new Date();
    const existingHistory = Array.isArray(currentData.purchaseHistory)
      ? [...currentData.purchaseHistory]
      : [];

    const updates: Record<string, unknown> = {
      status,
      lastChangedBy: userId,
      lastChangedAt: serverTimestamp(),
      version: currentVersion + 1,
    };

    if (status === 'bought') {
      const record = {
        boughtAt: Timestamp.fromDate(now),
        boughtBy: userId,
        quantity: Number(currentData.quantity) || 1,
      };
      updates.boughtAt = serverTimestamp();
      updates.lastBoughtAt = serverTimestamp();
      updates.lastBoughtBy = userId;
      updates.purchaseHistory = [...existingHistory, record];
    } else if (status === 'pending' && currentData.status === 'bought') {
      // Preserva a informação da compra anterior caso o item volte para pendente
      const previousBoughtAt = currentData.boughtAt || currentData.lastBoughtAt || null;
      const previousBoughtBy =
        (currentData.lastBoughtBy as string) ||
        (currentData.lastChangedBy as string) ||
        (currentData.addedBy as string);

      if (existingHistory.length === 0 && previousBoughtAt) {
        existingHistory.push({
          boughtAt: previousBoughtAt,
          boughtBy: previousBoughtBy,
          quantity: Number(currentData.quantity) || 1,
        });
      }

      updates.boughtAt = null;
      updates.lastBoughtAt = previousBoughtAt;
      updates.lastBoughtBy = previousBoughtBy;
      updates.purchaseHistory = existingHistory;
    }

    return updates;
  };

  if (typeof runTransaction === 'function') {
    let wasNoOp = false;
    await runTransaction(db, async (tx) => {
      const txSnap = await tx.get(itemRef);
      if (!txSnap.exists()) {
        throw new Error('Item não encontrado');
      }
      const updates = applyStatusTransition(txSnap.data());
      if (!updates) {
        wasNoOp = true;
        return;
      }
      tx.update(itemRef, updates);
    });
    if (wasNoOp) {
      return docToShoppingItem(itemId, initialData);
    }
  } else {
    const updates = applyStatusTransition(initialData);
    if (!updates) {
      return docToShoppingItem(itemId, initialData);
    }
    await updateDoc(itemRef, updates);
  }

  const updatedSnap = await getDoc(itemRef);
  return docToShoppingItem(itemId, updatedSnap.data()!);
};

// ============================
// 4. Editar dados do item
// ============================
export const updateShoppingItem = async (params: UpdateItemParams): Promise<ShoppingItem> => {
  const { itemId, userId, name, quantity, notes, expectedVersion } = params;

  const itemRef = doc(db, SHOPPING_COLLECTION, itemId);
  const snap = await getDoc(itemRef);

  if (!snap.exists()) {
    throw new Error('Item não encontrado');
  }

  const currentData = snap.data();
  const belongs = await verifyMembership(userId, currentData.houseId as string);
  if (!belongs) {
    throw new Error('Você não tem permissão para alterar este item');
  }

  const currentVersion = typeof currentData.version === 'number' ? currentData.version : 1;
  if (expectedVersion !== undefined && currentVersion !== expectedVersion) {
    throw new Error(
      'Este item foi alterado por outro morador. Atualize a lista e tente novamente.',
    );
  }

  const updates: Record<string, unknown> = {
    lastChangedBy: userId,
    lastChangedAt: serverTimestamp(),
    version: currentVersion + 1,
  };

  if (name !== undefined) {
    if (!name.trim()) throw new Error('Nome do item é obrigatório');
    if (name.trim().length > 80) throw new Error('Nome deve ter no máximo 80 caracteres');
    updates.name = name.trim();
  }

  if (quantity !== undefined) {
    if (quantity < 1 || !Number.isInteger(quantity)) {
      throw new Error('Quantidade deve ser um número inteiro positivo');
    }
    updates.quantity = quantity;
  }

  if (notes !== undefined) {
    if (notes && notes.length > 200)
      throw new Error('Observações devem ter no máximo 200 caracteres');
    updates.notes = notes ? notes.trim() : null;
  }

  await updateDoc(itemRef, updates);

  const updatedSnap = await getDoc(itemRef);
  return docToShoppingItem(itemId, updatedSnap.data()!);
};

// ============================
// 5. Excluir item
// ============================
export const deleteShoppingItem = async (itemId: string, userId: string): Promise<void> => {
  const itemRef = doc(db, SHOPPING_COLLECTION, itemId);
  const snap = await getDoc(itemRef);

  if (!snap.exists()) return;

  const currentData = snap.data();
  const belongs = await verifyMembership(userId, currentData.houseId as string);
  if (!belongs) {
    throw new Error('Você não tem permissão para excluir este item');
  }

  await deleteDoc(itemRef);
};

// ============================
// 6. Filtrar e consultar histórico de compras por mês (usando data de compra)
// ============================
export const filterShoppingHistoryByMonth = (
  items: ShoppingItem[],
  month: string,
): ShoppingHistoryEntry[] => {
  const entries: ShoppingHistoryEntry[] = [];
  const hasMonthFilter = Boolean(month && /^\d{4}-\d{2}$/.test(month));
  const [yearStr, monthStr] = hasMonthFilter ? month.split('-') : ['0', '0'];
  const targetYear = parseInt(yearStr, 10);
  const targetMonth = parseInt(monthStr, 10);

  const matchesMonth = (date: Date): boolean => {
    if (!hasMonthFilter) return true;
    return date.getFullYear() === targetYear && date.getMonth() + 1 === targetMonth;
  };

  for (const item of items) {
    const history = item.purchaseHistory || [];
    if (history.length > 0) {
      history.forEach((rec, index) => {
        if (matchesMonth(rec.boughtAt)) {
          entries.push({
            key: `${item.id}_hist_${index}_${rec.boughtAt.getTime()}`,
            item,
            boughtAt: rec.boughtAt,
            boughtBy: rec.boughtBy || item.lastBoughtBy || item.lastChangedBy,
            quantity: rec.quantity || item.quantity,
          });
        }
      });
    } else if (item.boughtAt && matchesMonth(item.boughtAt)) {
      entries.push({
        key: `${item.id}_bought_${item.boughtAt.getTime()}`,
        item,
        boughtAt: item.boughtAt,
        boughtBy: item.lastBoughtBy || item.lastChangedBy,
        quantity: item.quantity,
      });
    } else if (item.status !== 'bought' && item.lastBoughtAt && matchesMonth(item.lastBoughtAt)) {
      entries.push({
        key: `${item.id}_last_${item.lastBoughtAt.getTime()}`,
        item,
        boughtAt: item.lastBoughtAt,
        boughtBy: item.lastBoughtBy || item.lastChangedBy,
        quantity: item.quantity,
      });
    }
  }

  return entries.sort((a, b) => b.boughtAt.getTime() - a.boughtAt.getTime());
};

export const getShoppingHistoryByMonth = async (
  houseId: string,
  requestingUserId: string,
  month: string,
): Promise<ShoppingHistoryEntry[]> => {
  const items = await getHouseShoppingItems(houseId, requestingUserId);
  return filterShoppingHistoryByMonth(items, month);
};

// ============================
// 7. Assinatura em tempo real
// ============================
export const subscribeHouseShoppingItems = (
  houseId: string,
  userId: string,
  callback: (items: ShoppingItem[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe => {
  const itemsQuery = query(collection(db, SHOPPING_COLLECTION), where('houseId', '==', houseId));

  return onSnapshot(
    itemsQuery,
    (snapshot) => {
      const items = snapshot.docs.map((d) => docToShoppingItem(d.id, d.data()));
      items.sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
      callback(items);
    },
    (err) => {
      if (onError) onError(err);
    },
  );
};
