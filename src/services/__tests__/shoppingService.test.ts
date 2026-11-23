import { getDoc, setDoc } from 'firebase/firestore';
import { addShoppingItem } from '../shoppingService';

jest.mock('@/config/firebase', () => ({ db: {} }));
jest.mock('@/services/houseService', () => ({
  verifyMembership: jest.fn(async () => true),
}));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn((_, col, id) => ({ col, id: id ?? 'auto-id' })),
  collection: jest.fn((_, col) => col),
  getDoc: jest.fn(),
  setDoc: jest.fn(),
  serverTimestamp: jest.fn(() => 'mock-timestamp'),
  Timestamp: class {},
}));

const params = { houseId: 'house-1', userId: 'user-a', name: 'Detergente', requestId: 'req-1' };

beforeEach(() => jest.clearAllMocks());

test('cria o item mesmo quando a leitura prévia é negada (item ainda não existe)', async () => {
  (getDoc as jest.Mock).mockRejectedValue(
    Object.assign(new Error('Missing or insufficient permissions.'), {
      code: 'permission-denied',
    }),
  );
  const item = await addShoppingItem(params);
  expect(setDoc).toHaveBeenCalledTimes(1);
  expect(item.id).toBe('user-a_req-1');
  expect(item.name).toBe('Detergente');
});

test('envio repetido devolve o item já criado sem gravar de novo', async () => {
  (getDoc as jest.Mock).mockResolvedValue({
    exists: () => true,
    data: () => ({ houseId: 'house-1', name: 'Detergente', quantity: 1, addedBy: 'user-a' }),
  });
  const item = await addShoppingItem(params);
  expect(setDoc).not.toHaveBeenCalled();
  expect(item.name).toBe('Detergente');
});

test('outros erros de leitura (ex.: sem rede) não são engolidos', async () => {
  (getDoc as jest.Mock).mockRejectedValue(
    Object.assign(new Error('offline'), { code: 'unavailable' }),
  );
  await expect(addShoppingItem(params)).rejects.toThrow('offline');
  expect(setDoc).not.toHaveBeenCalled();
});
