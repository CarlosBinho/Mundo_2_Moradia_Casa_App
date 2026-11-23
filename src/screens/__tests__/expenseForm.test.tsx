import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { ExpenseForm } from '../Finance';
import { Session } from '../Session';

jest.setTimeout(60000);
jest.mock('@/ui/DesignIcon', () => ({ DesignIcon: () => null }));
jest.mock('../Nudges', () => ({
  useNudgeSender: () => ({ ask: jest.fn(), wasSent: () => false }),
}));
jest.mock('@/ui/Avatar', () => ({ Avatar: () => null, avatarColors: () => ['#fff', '#000'] }));
// O usuário é o mesmo objeto a cada render, como no app.
const mockAuth = { user: { uid: 'ana', displayName: 'Ana' } };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
const mockCreate = jest.fn();
jest.mock('@/services/expenseService', () => ({
  createExpense: (...a: unknown[]) => mockCreate(...a),
  dateKey: () => '2026-11-15',
}));
jest.mock('@/services/api', () => ({ newRequestId: () => 'req' }));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: jest.fn(),
  usePreventRemove: jest.fn(),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const members = ['ana', 'bruno', 'camila'].map((id) => ({
  houseId: 'h',
  userId: id,
  joinedAt: new Date(),
  displayName: id[0].toUpperCase() + id.slice(1),
  phone: null,
}));
const house = {
  id: 'h',
  name: 'Casa',
  inviteCode: 'X',
  createdBy: 'ana',
  createdAt: new Date(),
};
const navigation = { goBack: jest.fn(), replace: jest.fn(), dispatch: jest.fn() };

function open() {
  return render(
    <Session.Provider value={{ house, members, refresh: async () => {} }}>
      <ExpenseForm
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        navigation={navigation as any}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        route={{ key: 'k', name: 'Form', params: undefined } as any}
      />
    </Session.Provider>,
  );
}

beforeEach(() => jest.clearAllMocks());

test('o valor digitado para um morador permanece e pode ser apagado', () => {
  const ui = open();
  const bruno = () => ui.getByLabelText('Valor pendente de Bruno (R$)');
  expect(bruno().props.value).toBe('');
  fireEvent.changeText(bruno(), '6');
  expect(bruno().props.value).toBe('6');
  fireEvent.changeText(bruno(), '60,00');
  expect(bruno().props.value).toBe('60,00');
  fireEvent.changeText(bruno(), '');
  expect(bruno().props.value).toBe('');
});

test('dividir igualmente preenche os valores e quem recebe fica em 0,00', () => {
  const ui = open();
  fireEvent.changeText(ui.getByLabelText('Total da despesa (R$)'), '180,00');
  fireEvent.press(ui.getByText('Dividir o total igualmente'));
  expect(ui.getByLabelText('Valor pendente de Bruno (R$)').props.value).toBe('60,00');
  expect(ui.getByLabelText('Valor pendente de Camila (R$)').props.value).toBe('60,00');
  expect(ui.getByLabelText('Valor pendente de Ana (R$)').props.value).toBe('0,00');
});

test('erro de preenchimento aparece e nada é salvo; depois de corrigir, salva os valores', async () => {
  mockCreate.mockResolvedValue({ id: 'e1' });
  const ui = open();
  fireEvent.press(ui.getByText('Avançar'));
  expect(ui.getByRole('alert')).toBeTruthy();
  expect(mockCreate).not.toHaveBeenCalled();

  fireEvent.changeText(ui.getByLabelText('Título da despesa'), 'Internet');
  fireEvent.changeText(ui.getByLabelText('Total da despesa (R$)'), '120,00');
  fireEvent.changeText(ui.getByLabelText('Valor pendente de Bruno (R$)'), '40,00');
  fireEvent.changeText(ui.getByLabelText('Valor pendente de Camila (R$)'), '40,00');
  fireEvent.press(ui.getByText('Avançar'));
  fireEvent.press(ui.getByText('Salvar'));
  await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
  const sent = mockCreate.mock.calls[0][0];
  expect(sent.totalCents).toBe(12000);
  expect(sent.splits).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ memberId: 'bruno', amountCents: 4000 }),
      expect.objectContaining({ memberId: 'camila', amountCents: 4000 }),
      expect.objectContaining({ memberId: 'ana', amountCents: 0 }),
    ]),
  );
  expect(navigation.replace).toHaveBeenCalledWith('Detail', { expenseId: 'e1' });
});
