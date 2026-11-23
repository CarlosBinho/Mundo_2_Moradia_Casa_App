import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { ShoppingScreen } from '../Shopping';
import { Session } from '../Session';

jest.setTimeout(60000);
jest.mock('@/ui/DesignIcon', () => ({ DesignIcon: () => null }));
const mockAsk = jest.fn();
jest.mock('../Nudges', () => ({
  useNudgeSender: () => ({ ask: mockAsk, wasSent: () => false }),
}));
jest.mock('@/ui/Avatar', () => ({ Avatar: () => null, avatarColors: () => ['#fff', '#000'] }));
jest.mock('@/ui/AccountButton', () => ({ AccountButton: () => null }));
// O usuário é o mesmo objeto a cada render, como no app.
const mockAuth = { user: { uid: 'ana', displayName: 'Ana' } };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
const mockAdd = jest.fn();
const mockStatus = jest.fn();
let mockItems: unknown[] = [];
jest.mock('@/services/shoppingService', () => ({
  subscribeHouseShoppingItems: (_h: string, _u: string, onItems: (items: unknown[]) => void) => {
    onItems(mockItems);
    return () => {};
  },
  filterShoppingHistoryByMonth: () => [],
  addShoppingItem: (...a: unknown[]) => mockAdd(...a),
  updateShoppingItemStatus: (...a: unknown[]) => mockStatus(...a),
}));
jest.mock('@/services/api', () => ({ newRequestId: () => 'req' }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const house = { id: 'h', name: 'Casa', inviteCode: 'X', createdBy: 'ana', createdAt: new Date() };
const members = [
  { houseId: 'h', userId: 'ana', joinedAt: new Date(), displayName: 'Ana', phone: null },
];
const cafe = {
  id: 'i1',
  houseId: 'h',
  name: 'Café',
  quantity: 1,
  notes: null,
  status: 'pending',
  addedBy: 'ana',
  addedAt: new Date(),
  lastChangedBy: 'ana',
  lastChangedAt: new Date(),
  boughtAt: null,
  lastBoughtAt: null,
  lastBoughtBy: null,
  purchaseHistory: [],
  version: 3,
};

function open() {
  return render(
    <Session.Provider value={{ house, members, refresh: async () => {} }}>
      <ShoppingScreen
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        navigation={{ navigate: jest.fn() } as any}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        route={{ key: 'k', name: 'Shopping', params: undefined } as any}
      />
    </Session.Provider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockItems = [];
});

test('lista vazia mostra o estado "Lista em dia"', () => {
  const ui = open();
  expect(ui.getByText('Lista em dia')).toBeTruthy();
});

test('o botão + abre a folha, valida o nome e adiciona o item', async () => {
  mockAdd.mockResolvedValue({});
  const ui = open();
  expect(ui.queryByLabelText('Nome do produto')).toBeNull();
  fireEvent.press(ui.getByLabelText('Adicionar item à lista'));
  expect(ui.getByText('Novo item')).toBeTruthy();

  fireEvent.press(ui.getByText('Adicionar'));
  expect(ui.getAllByText('Informe o nome do item.').length).toBeGreaterThan(0);
  expect(mockAdd).not.toHaveBeenCalled();

  fireEvent.changeText(ui.getByLabelText('Nome do produto'), 'Detergente');
  fireEvent.changeText(ui.getByLabelText('Quantidade'), '2');
  fireEvent.press(ui.getByText('Adicionar'));
  await waitFor(() => expect(mockAdd).toHaveBeenCalledTimes(1));
  expect(mockAdd.mock.calls[0][0]).toMatchObject({
    houseId: 'h',
    userId: 'ana',
    name: 'Detergente',
    quantity: 2,
  });
  await waitFor(() => expect(ui.queryByLabelText('Nome do produto')).toBeNull());
});

test('falha ao adicionar aparece dentro da folha e ela continua aberta', async () => {
  mockAdd.mockRejectedValue(new Error('Sem conexão com o serviço.'));
  const ui = open();
  fireEvent.press(ui.getByLabelText('Adicionar item à lista'));
  fireEvent.changeText(ui.getByLabelText('Nome do produto'), 'Arroz');
  fireEvent.press(ui.getByText('Adicionar'));
  await waitFor(() =>
    expect(ui.getAllByText('Sem conexão com o serviço.').length).toBeGreaterThan(0),
  );
  expect(ui.getByLabelText('Nome do produto').props.value).toBe('Arroz');
});

test('um toque no círculo coloca o item no carrinho', async () => {
  mockItems = [cafe];
  mockStatus.mockResolvedValue({});
  const ui = open();
  expect(ui.getByText('Café')).toBeTruthy();
  fireEvent.press(ui.getByLabelText('Colocar Café no carrinho'));
  await waitFor(() =>
    expect(mockStatus).toHaveBeenCalledWith('i1', 'ana', 'in_cart', { expectedVersion: 3 }),
  );
});
