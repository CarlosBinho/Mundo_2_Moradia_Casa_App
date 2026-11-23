import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { Home } from '../Home';
import { Session } from '../Session';

jest.setTimeout(60000);
jest.mock('@/ui/DesignIcon', () => ({ DesignIcon: () => null }));
let mockNudges: unknown[] = [];
jest.mock('../Nudges', () => ({ useNudges: () => mockNudges }));
const mockSeen = jest.fn(async () => undefined);
jest.mock('@/services/nudgeService', () => ({
  ...jest.requireActual('@/services/nudgeService'),
  markNudgeSeen: (...a: unknown[]) => mockSeen(...(a as [])),
}));
jest.mock('@/config/firebase', () => ({ db: {} }));
jest.mock('@/ui/Avatar', () => ({ Avatar: () => null, avatarColors: () => ['#fff', '#000'] }));
const mockAuth = { user: { uid: 'ana', displayName: 'Ana Paula' } };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
let mockBalance = { remaining: 0, totalReceivable: 0 };
let mockOccurrences: unknown[] = [];
let mockShopping: unknown[] = [];
jest.mock('@/services/expenseService', () => ({ getMemberBalance: async () => mockBalance }));
jest.mock('@/services/taskService', () => ({ getCurrentOccurrences: async () => mockOccurrences }));
jest.mock('@/services/shoppingService', () => ({
  getHouseShoppingItems: async () => mockShopping,
}));
jest.mock('@/services/houseService', () => ({}));
jest.mock('@react-navigation/native', () => ({
  // Roda o efeito de foco uma vez, como ao abrir a aba.
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, []),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const house = {
  id: 'h',
  name: 'Casa Aurora',
  inviteCode: 'X',
  createdBy: 'ana',
  createdAt: new Date(),
};
const navigate = jest.fn();
function open() {
  return render(
    <Session.Provider value={{ house, members: [], refresh: async () => {} }}>
      <Home
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        navigation={{ navigate } as any}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        route={{ key: 'k', name: 'Home', params: undefined } as any}
      />
    </Session.Provider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockBalance = { remaining: 0, totalReceivable: 0 };
  mockOccurrences = [];
  mockShopping = [];
  mockNudges = [];
});

test('sem pendências mostra só "Tudo em dia"', async () => {
  const ui = open();
  await waitFor(() => expect(ui.getByText('Tudo em dia')).toBeTruthy());
  expect(ui.queryByText('Você precisa pagar')).toBeNull();
  expect(ui.queryByText('Falta comprar')).toBeNull();
});

test('pendências aparecem e levam à aba certa, sem abrir formulário', async () => {
  mockBalance = { remaining: 4000, totalReceivable: 0 };
  mockOccurrences = [{ id: 'o1', assigneeId: 'ana', dueDate: new Date(), status: 'pending' }];
  mockShopping = [{ id: 'i1', status: 'pending' }];
  const ui = open();
  await waitFor(() => expect(ui.getByText('Você precisa pagar')).toBeTruthy());
  expect(ui.queryByText('Tudo em dia')).toBeNull();
  expect(ui.queryByText('Falta te pagarem')).toBeNull();

  fireEvent.press(ui.getByText('1 tarefa sua pendente'));
  expect(navigate).toHaveBeenLastCalledWith('Tasks');
  fireEvent.press(ui.getByText('Falta comprar'));
  expect(navigate).toHaveBeenLastCalledWith('Shopping');
  fireEvent.press(ui.getByText('Você precisa pagar'));
  expect(navigate).toHaveBeenLastCalledWith('Accounts');
});

test('atalhos de adicionar abrem a criação de cada coisa', async () => {
  const ui = open();
  await waitFor(() => expect(ui.getByText('Tudo em dia')).toBeTruthy());
  fireEvent.press(ui.getByText('Despesa'));
  expect(navigate).toHaveBeenLastCalledWith('Form');
  fireEvent.press(ui.getByText('Tarefa'));
  expect(navigate).toHaveBeenLastCalledWith('Tasks', { create: expect.any(Number) });
  fireEvent.press(ui.getByText('Item de compra'));
  expect(navigate).toHaveBeenLastCalledWith('Shopping', { create: expect.any(Number) });
});

test('lembrete recebido aparece, sem nome quando é anônimo, e abre o assunto', async () => {
  mockNudges = [
    {
      id: 'n1',
      houseId: 'h',
      toUserId: 'ana',
      fromUserId: null,
      kind: 'expense',
      refId: 'e9',
      title: 'Internet',
    },
  ];
  const ui = open();
  await waitFor(() => expect(ui.getByText('Alguém da casa te lembrou')).toBeTruthy());
  fireEvent.press(ui.getByText('Sobre: Internet (conta a pagar)'));
  expect(mockSeen).toHaveBeenCalledWith('n1');
  expect(navigate).toHaveBeenLastCalledWith('Detail', { expenseId: 'e9' });
});
