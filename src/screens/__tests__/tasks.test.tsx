import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { TasksScreen } from '../Tasks';
import { Session } from '../Session';

jest.setTimeout(60000);
jest.mock('@/ui/DesignIcon', () => ({ DesignIcon: () => null }));
const mockAsk = jest.fn();
jest.mock('../Nudges', () => ({
  useNudgeSender: () => ({ ask: mockAsk, wasSent: () => false }),
}));
jest.mock('@/ui/Avatar', () => ({ Avatar: () => null, avatarColors: () => ['#fff', '#000'] }));
jest.mock('@/ui/AccountButton', () => ({ AccountButton: () => null }));
const mockShowActions = jest.fn();
jest.mock('@/ui/ActionSheet', () => ({ useActionSheet: () => [mockShowActions, null] }));
const mockAuth = { user: { uid: 'ana', displayName: 'Ana' } };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
const mockCreate = jest.fn();
const mockComplete = jest.fn();
let mockOccurrences: unknown[] = [];
let mockTasks: unknown[] = [];
jest.mock('@/services/taskService', () => ({
  getHouseTasks: async () => mockTasks,
  getCurrentOccurrences: async () => mockOccurrences,
  getHouseOccurrencesByMonth: async () => [],
  checkOverdueOccurrences: async () => undefined,
  formatTaskFrequency: () => 'Semanal',
  createTask: (...a: unknown[]) => mockCreate(...a),
  completeOccurrence: (...a: unknown[]) => mockComplete(...a),
}));
jest.mock('@/services/notificationService', () => ({
  getNotificationPreference: async () => false,
  setNotificationPreference: jest.fn(),
  requestAndRegisterPushNotifications: async () => ({}),
  syncTaskReminders: async () => undefined,
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const house = { id: 'h', name: 'Casa', inviteCode: 'X', createdBy: 'ana', createdAt: new Date() };
const members = ['ana', 'bruno'].map((id) => ({
  houseId: 'h',
  userId: id,
  joinedAt: new Date(),
  displayName: id[0].toUpperCase() + id.slice(1),
  phone: null,
}));
const task = {
  id: 't1',
  houseId: 'h',
  title: 'Limpar a cozinha',
  description: 'Pia e fogão',
  frequency: 'weekly',
  rotationOrder: ['ana', 'bruno'],
  currentRotationIndex: 0,
  active: true,
};
const occurrence = {
  id: 'o1',
  taskId: 't1',
  houseId: 'h',
  assigneeId: 'ana',
  dueDate: new Date(),
  status: 'pending',
  completedAt: null,
  createdAt: new Date(),
};

function open(params?: object) {
  return render(
    <Session.Provider value={{ house, members, refresh: async () => {} }}>
      <TasksScreen
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        navigation={{ navigate: jest.fn() } as any}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        route={{ key: 'k', name: 'Tasks', params } as any}
      />
    </Session.Provider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockOccurrences = [];
  mockTasks = [];
});

test('o botão + abre a folha de nova tarefa, valida o título e cria com o rodízio', async () => {
  mockCreate.mockResolvedValue({});
  const ui = open();
  await waitFor(() => expect(ui.getByText('Tudo em dia por aqui')).toBeTruthy());
  expect(ui.queryByLabelText('Título da tarefa')).toBeNull();

  fireEvent.press(ui.getByLabelText('Nova tarefa'));
  expect(ui.getByLabelText('Título da tarefa')).toBeTruthy();
  fireEvent.press(ui.getByText('Criar'));
  expect(ui.getAllByText('Título da tarefa é obrigatório.').length).toBeGreaterThan(0);
  expect(mockCreate).not.toHaveBeenCalled();

  fireEvent.changeText(ui.getByLabelText('Título da tarefa'), 'Tirar o lixo');
  fireEvent.press(ui.getByText('Criar'));
  await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
  expect(mockCreate.mock.calls[0][0]).toMatchObject({
    houseId: 'h',
    title: 'Tirar o lixo',
    frequency: 'weekly',
    rotationOrder: ['ana', 'bruno'],
  });
  await waitFor(() => expect(ui.queryByLabelText('Título da tarefa')).toBeNull());
});

test('o atalho do Início já abre a folha de nova tarefa', async () => {
  const ui = open({ create: 1 });
  await waitFor(() => expect(ui.getByLabelText('Título da tarefa')).toBeTruthy());
});

test('tocar numa tarefa abre os detalhes em folha e permite concluir', async () => {
  mockTasks = [task];
  mockOccurrences = [occurrence];
  mockComplete.mockResolvedValue({});
  const ui = open();
  await waitFor(() => expect(ui.getByText('Limpar a cozinha')).toBeTruthy());
  expect(ui.queryByText('Marcar como concluída')).toBeNull();
  fireEvent.press(ui.getByText('Limpar a cozinha'));
  expect(ui.getByText('Pia e fogão')).toBeTruthy();
  fireEvent.press(ui.getByText('Marcar como concluída'));
  await waitFor(() => expect(mockComplete).toHaveBeenCalledTimes(1));
  expect(mockComplete.mock.calls[0][0]).toBe('o1');
  await waitFor(() => expect(ui.queryByText('Marcar como concluída')).toBeNull());
});

test('o menu "…" oferece histórico, gerenciar e lembretes', async () => {
  const ui = open();
  await waitFor(() => expect(ui.getByText('Tudo em dia por aqui')).toBeTruthy());
  fireEvent.press(ui.getByLabelText('Mais opções de tarefas'));
  const labels = mockShowActions.mock.calls[0][0].options.map((o: { label: string }) => o.label);
  expect(labels).toEqual(['Histórico do mês', 'Gerenciar tarefas da casa', 'Ativar lembretes']);
});

test('tarefa pendente de outra pessoa oferece "Lembrar" nos detalhes; a minha não', async () => {
  mockTasks = [task];
  mockOccurrences = [{ ...occurrence, id: 'o2', assigneeId: 'bruno' }];
  const ui = open();
  await waitFor(() => expect(ui.getByText('Limpar a cozinha')).toBeTruthy());
  fireEvent.press(ui.getByText('Limpar a cozinha'));
  expect(ui.queryByText('Marcar como concluída')).toBeNull();
  fireEvent.press(ui.getByText('Lembrar Bruno'));
  expect(mockAsk).toHaveBeenCalledWith(
    { kind: 'task', refId: 'o2', title: 'Limpar a cozinha' },
    expect.objectContaining({ userId: 'bruno' }),
  );
});
