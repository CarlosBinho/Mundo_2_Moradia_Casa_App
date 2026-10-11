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
  orderBy,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/config/firebase';
import { ShoppingItem, ShoppingItemStatus } from '@/types/shopping';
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
});

export interface AddItemParams {
  houseId: string;
  userId: string;
  name: string;
  quantity?: number;
  notes?: string;
}

export interface UpdateItemParams {
  itemId: string;
  userId: string;
  name?: string;
  quantity?: number;
  notes?: string | null;
}

// ============================
// 1. Adicionar item à lista
// ============================
export const addShoppingItem = async (params: AddItemParams): Promise<ShoppingItem> => {
  const { houseId, userId, name, quantity = 1, notes } = params;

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

  const itemRef = doc(collection(db, SHOPPING_COLLECTION));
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
  };

  await setDoc(itemRef, itemData);

  return {
    ...itemData,
    addedAt: now,
    lastChangedAt: now,
    boughtAt: null,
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

  const itemsQuery = query(
    collection(db, SHOPPING_COLLECTION),
    where('houseId', '==', houseId),
  );

  const snapshot = await getDocs(itemsQuery);
  const items = snapshot.docs.map((d) => docToShoppingItem(d.id, d.data()));
  return items.sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
};

// ============================
// 3. Alterar status do item
// ============================
export const updateShoppingItemStatus = async (
  itemId: string,
  userId: string,
  status: ShoppingItemStatus,
): Promise<ShoppingItem> => {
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

  const now = new Date();
  const updates: Record<string, unknown> = {
    status,
    lastChangedBy: userId,
    lastChangedAt: serverTimestamp(),
  };

  if (status === 'bought') {
    updates.boughtAt = serverTimestamp();
  } else if (status === 'pending' && currentData.status === 'bought') {
    // Voltar para pendente preserva que foi alterado
    updates.boughtAt = null;
  }

  await updateDoc(itemRef, updates);

  const updatedSnap = await getDoc(itemRef);
  return docToShoppingItem(itemId, updatedSnap.data()!);
};

// ============================
// 4. Editar dados do item
// ============================
export const updateShoppingItem = async (params: UpdateItemParams): Promise<ShoppingItem> => {
  const { itemId, userId, name, quantity, notes } = params;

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

  const updates: Record<string, unknown> = {
    lastChangedBy: userId,
    lastChangedAt: serverTimestamp(),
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
    if (notes && notes.length > 200) throw new Error('Observações devem ter no máximo 200 caracteres');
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
// 6. Assinatura em tempo real
// ============================
export const subscribeHouseShoppingItems = (
  houseId: string,
  userId: string,
  callback: (items: ShoppingItem[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe => {
  const itemsQuery = query(
    collection(db, SHOPPING_COLLECTION),
    where('houseId', '==', houseId),
  );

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
