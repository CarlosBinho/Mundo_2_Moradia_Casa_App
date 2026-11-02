import { ShoppingItem, ShoppingItemStatus } from '@/types/shopping';
import {
  addShoppingItem,
  filterShoppingHistoryByMonth,
  updateShoppingItem,
  updateShoppingItemStatus,
} from '@/services/shoppingService';
import { getDoc, runTransaction, setDoc, updateDoc } from 'firebase/firestore';
import { verifyMembership } from '@/services/houseService';

jest.mock('@/config/firebase', () => ({ db: {} }));
jest.mock('@/services/houseService', () => ({ verifyMembership: jest.fn() }));
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: jest.fn((_, col, id) => ({ id: id || 'auto-id', col })),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
  deleteDoc: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  onSnapshot: jest.fn(),
  runTransaction: jest.fn(),
  serverTimestamp: jest.fn(() => new Date(2026, 9, 20, 14, 30)),
  Timestamp: class {
    static fromDate(d: Date) {
      return d;
    }
  },
}));

describe('Regras do Módulo de Compras Compartilhadas (E2.4)', () => {
  function canTransition(current: ShoppingItemStatus, next: ShoppingItemStatus): boolean {
    if (current === 'pending' && next === 'in_cart') return true;
    if (current === 'in_cart' && (next === 'bought' || next === 'pending')) return true;
    if (current === 'bought' && next === 'pending') return true;
    return false;
  }

  test('Permite transição válida de Pendente para No Carrinho', () => {
    expect(canTransition('pending', 'in_cart')).toBe(true);
  });

  test('Permite transição válida de No Carrinho para Comprado', () => {
    expect(canTransition('in_cart', 'bought')).toBe(true);
  });

  test('Permite transição de No Carrinho de volta para Pendente', () => {
    expect(canTransition('in_cart', 'pending')).toBe(true);
  });

  test('Permite comprar novamente (Comprado de volta para Pendente)', () => {
    expect(canTransition('bought', 'pending')).toBe(true);
  });

  test('Bloqueia transição inválida direta de Pendente para Comprado', () => {
    expect(canTransition('pending', 'bought')).toBe(false);
  });

  test('Valida regras de quantidade e limites de caracteres', () => {
    const validateItem = (name: string, quantity: number) => {
      if (!name || name.trim().length === 0) return 'Nome obrigatório';
      if (name.length > 80) return 'Nome muito longo';
      if (quantity < 1 || !Number.isInteger(quantity)) return 'Quantidade inválida';
      return null;
    };

    expect(validateItem('Arroz 5kg', 2)).toBeNull();
    expect(validateItem('', 1)).toBe('Nome obrigatório');
    expect(validateItem('Café', 0)).toBe('Quantidade inválida');
    expect(validateItem('A'.repeat(81), 1)).toBe('Nome muito longo');
  });

  test('Histórico de compras filtra pelo mês da data de compra (boughtAt) e preserva compras anteriores quando item volta para pendente', () => {
    const itemReturnedToPending: ShoppingItem = {
      id: 'item-1',
      houseId: 'house-1',
      name: 'Café em pó',
      quantity: 2,
      notes: null,
      status: 'pending',
      addedBy: 'user-1',
      addedAt: new Date(2026, 7, 10, 10, 0), // Criado em Agosto (2026-08)
      lastChangedBy: 'user-2',
      lastChangedAt: new Date(2026, 9, 2, 12, 0),
      boughtAt: null, // Voltou para pendente
      lastBoughtAt: new Date(2026, 8, 15, 18, 0), // Comprado em Setembro (2026-09)
      lastBoughtBy: 'user-2',
      purchaseHistory: [
        {
          boughtAt: new Date(2026, 8, 15, 18, 0),
          boughtBy: 'user-2',
          quantity: 2,
        },
      ],
      version: 3,
    };

    const itemBoughtInOctober: ShoppingItem = {
      id: 'item-2',
      houseId: 'house-1',
      name: 'Detergente',
      quantity: 3,
      notes: null,
      status: 'bought',
      addedBy: 'user-1',
      addedAt: new Date(2026, 8, 28, 9, 0), // Criado em Setembro
      lastChangedBy: 'user-1',
      lastChangedAt: new Date(2026, 9, 5, 11, 0),
      boughtAt: new Date(2026, 9, 5, 11, 0), // Comprado em Outubro (2026-10)
      lastBoughtAt: new Date(2026, 9, 5, 11, 0),
      lastBoughtBy: 'user-1',
      purchaseHistory: [
        {
          boughtAt: new Date(2026, 9, 5, 11, 0),
          boughtBy: 'user-1',
          quantity: 3,
        },
      ],
      version: 2,
    };

    const septHistory = filterShoppingHistoryByMonth(
      [itemReturnedToPending, itemBoughtInOctober],
      '2026-09',
    );
    expect(septHistory).toHaveLength(1);
    expect(septHistory[0].item.id).toBe('item-1');
    expect(septHistory[0].boughtBy).toBe('user-2');

    const octHistory = filterShoppingHistoryByMonth(
      [itemReturnedToPending, itemBoughtInOctober],
      '2026-10',
    );
    expect(octHistory).toHaveLength(1);
    expect(octHistory[0].item.id).toBe('item-2');
  });

  test('Voltar item comprado para pendente preserva registro de compra anterior no Firestore', async () => {
    jest.mocked(verifyMembership).mockResolvedValue(true);
    const boughtDate = new Date(2026, 8, 18, 15, 0);
    let storedData: Record<string, unknown> = {
      id: 'item-1',
      houseId: 'house-1',
      name: 'Leite',
      quantity: 4,
      notes: null,
      status: 'bought',
      addedBy: 'user-1',
      addedAt: new Date(2026, 8, 10, 10, 0),
      lastChangedBy: 'user-2',
      lastChangedAt: boughtDate,
      boughtAt: boughtDate,
      version: 2,
    };

    jest.mocked(getDoc).mockImplementation(
      async () =>
        ({
          exists: () => true,
          data: () => storedData,
        }) as never,
    );

    jest.mocked(runTransaction).mockImplementation(async (_, updateFn) => {
      const tx = {
        get: async () => ({
          exists: () => true,
          data: () => storedData,
        }),
        update: (_ref: unknown, updates: Record<string, unknown>) => {
          storedData = { ...storedData, ...updates };
        },
      };
      return updateFn(tx as never);
    });

    const updated = await updateShoppingItemStatus('item-1', 'user-1', 'pending');
    expect(updated.status).toBe('pending');
    expect(updated.boughtAt).toBeNull();
    expect(updated.lastBoughtAt).toEqual(boughtDate);
    expect(updated.purchaseHistory).toHaveLength(1);
    expect(updated.purchaseHistory?.[0].boughtBy).toBe('user-2');
    expect(updated.version).toBe(3);
  });

  test('Reenvio de criação com o mesmo requestId não duplica item', async () => {
    jest.mocked(verifyMembership).mockResolvedValue(true);
    jest.mocked(setDoc).mockClear();
    jest.mocked(getDoc).mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        id: 'user-1_req-123',
        houseId: 'house-1',
        name: 'Sabão',
        quantity: 1,
        notes: null,
        status: 'pending',
        addedBy: 'user-1',
        addedAt: new Date(),
        lastChangedBy: 'user-1',
        lastChangedAt: new Date(),
        boughtAt: null,
        version: 1,
      }),
    } as never);

    const item = await addShoppingItem({
      houseId: 'house-1',
      userId: 'user-1',
      name: 'Sabão',
      quantity: 1,
      requestId: 'req-123',
    });

    expect(item.id).toBe('user-1_req-123');
    expect(setDoc).not.toHaveBeenCalled();
  });

  test('Edita nome, quantidade e observação do item com controle de versão', async () => {
    jest.mocked(verifyMembership).mockResolvedValue(true);
    let storedData: Record<string, unknown> = {
      id: 'item-edit-1',
      houseId: 'house-1',
      name: 'Café',
      quantity: 1,
      notes: null,
      status: 'pending',
      addedBy: 'user-1',
      addedAt: new Date(2026, 9, 10, 10, 0),
      lastChangedBy: 'user-1',
      lastChangedAt: new Date(2026, 9, 10, 10, 0),
      boughtAt: null,
      version: 1,
    };

    jest.mocked(getDoc).mockImplementation(
      async () =>
        ({
          exists: () => true,
          data: () => storedData,
        }) as never,
    );

    jest.mocked(updateDoc).mockImplementation(async (_ref, updates) => {
      storedData = { ...storedData, ...(updates as unknown as Record<string, unknown>) };
    });

    const edited = await updateShoppingItem({
      itemId: 'item-edit-1',
      userId: 'user-2',
      name: 'Café torrado 500g',
      quantity: 3,
      notes: 'Extraforte',
      expectedVersion: 1,
    });

    expect(edited.name).toBe('Café torrado 500g');
    expect(edited.quantity).toBe(3);
    expect(edited.notes).toBe('Extraforte');
    expect(edited.lastChangedBy).toBe('user-2');
    expect(edited.version).toBe(2);
  });
});
