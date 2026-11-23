import { Alert } from 'react-native';
import { renderHook, act } from '@testing-library/react-native';
import { useNudgeSender } from '../Nudges';

const mockAuth = { user: { uid: 'ana', displayName: 'Ana' } };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
const mockSession = { house: { id: 'h' }, members: [] };
jest.mock('../Session', () => ({ useSession: () => mockSession }));
jest.mock('expo-notifications', () => ({ scheduleNotificationAsync: jest.fn() }));
const mockSend = jest.fn();
jest.mock('@/services/nudgeService', () => {
  class AlreadyNudgedError extends Error {}
  return { AlreadyNudgedError, sendNudge: (...a: unknown[]) => mockSend(...a) };
});

const bruno = {
  houseId: 'h',
  userId: 'bruno',
  joinedAt: new Date(),
  displayName: 'Bruno Henrique',
  phone: null,
};
const target = { kind: 'expense' as const, refId: 'e1', title: 'Internet' };
type Btn = { text: string; onPress?: () => void };

beforeEach(() => jest.clearAllMocks());

test('pergunta com ou sem nome e envia conforme a escolha', async () => {
  mockSend.mockResolvedValue(undefined);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { result } = renderHook(() => useNudgeSender());
  act(() => result.current.ask(target, bruno));
  expect(alert.mock.calls[0][0]).toBe('Lembrar Bruno?');
  const buttons = alert.mock.calls[0][2] as Btn[];
  expect(buttons.map((b) => b.text)).toEqual([
    'Enviar com meu nome',
    'Enviar sem meu nome',
    'Cancelar',
  ]);

  await act(async () => buttons[1].onPress?.());
  expect(mockSend).toHaveBeenCalledWith(
    expect.objectContaining({ fromUserId: 'ana', toUserId: 'bruno', anonymous: true, refId: 'e1' }),
  );
  expect(result.current.wasSent('e1', 'bruno')).toBe(true);
});

test('falha no envio avisa e não marca como enviado', async () => {
  mockSend.mockRejectedValue(new Error('Sem conexão.'));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { result } = renderHook(() => useNudgeSender());
  act(() => result.current.ask(target, bruno));
  await act(async () => (alert.mock.calls[0][2] as Btn[])[0].onPress?.());
  expect(alert).toHaveBeenLastCalledWith('Não foi possível enviar', 'Sem conexão.');
  expect(result.current.wasSent('e1', 'bruno')).toBe(false);
});
