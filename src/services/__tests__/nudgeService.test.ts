import { getDoc, setDoc } from 'firebase/firestore';
import { AlreadyNudgedError, buildNudgeId, describeNudge, sendNudge } from '../nudgeService';

jest.mock('@/config/firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn((_, col, id) => ({ col, id })),
  collection: jest.fn(),
  getDoc: jest.fn(),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
  onSnapshot: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  serverTimestamp: jest.fn(() => 'ts'),
  Timestamp: class {},
}));

const base = {
  houseId: 'h',
  fromUserId: 'ana',
  toUserId: 'bruno',
  kind: 'expense' as const,
  refId: 'e1',
  title: 'Internet',
};

beforeEach(() => {
  jest.clearAllMocks();
  (getDoc as jest.Mock).mockResolvedValue({ exists: () => false });
});

test('o id vale por pessoa, item e dia, e não depende de quem envia', () => {
  const day = new Date(2026, 10, 15, 22);
  expect(buildNudgeId('bruno', 'expense', 'e1', day)).toBe('bruno_expense_e1_20261115');
});

test('lembrete com nome grava o remetente', async () => {
  await sendNudge({ ...base, anonymous: false });
  const data = (setDoc as jest.Mock).mock.calls[0][1];
  expect(data).toMatchObject({
    toUserId: 'bruno',
    fromUserId: 'ana',
    kind: 'expense',
    seenAt: null,
  });
});

test('lembrete anônimo não grava quem enviou', async () => {
  await sendNudge({ ...base, anonymous: true });
  expect((setDoc as jest.Mock).mock.calls[0][1].fromUserId).toBeNull();
});

test('segundo lembrete no mesmo dia é recusado sem gravar', async () => {
  (getDoc as jest.Mock).mockResolvedValue({ exists: () => true });
  await expect(sendNudge({ ...base, anonymous: false })).rejects.toBeInstanceOf(AlreadyNudgedError);
  expect(setDoc).not.toHaveBeenCalled();
});

test('não envia lembrete para si mesmo', async () => {
  await expect(sendNudge({ ...base, toUserId: 'ana', anonymous: false })).rejects.toThrow();
  expect(setDoc).not.toHaveBeenCalled();
});

test('o texto mostra o nome só quando o lembrete não é anônimo', () => {
  expect(describeNudge({ fromUserId: 'ana', kind: 'task', title: 'Lixo' }, 'Ana')).toEqual({
    title: 'Ana lembrou você',
    body: 'Tarefa: Lixo',
  });
  expect(describeNudge({ fromUserId: null, kind: 'shopping', title: 'Café' }, 'Ana').title).toBe(
    'Alguém da casa lembrou você',
  );
});
