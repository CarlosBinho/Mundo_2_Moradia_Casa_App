import { getDoc, setDoc } from 'firebase/firestore';
import {
  AlreadyNudgedError,
  buildNudgeId,
  describeNudge,
  extractNudgeFromNotification,
  sendNudge,
} from '../nudgeService';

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
    title: 'Ana te lembrou',
    body: 'Sobre: Lixo (tarefa)',
  });
  expect(describeNudge({ fromUserId: null, kind: 'shopping', title: 'Café' }, 'Ana').title).toBe(
    'Alguém da casa te lembrou',
  );
});

describe('notificação imediata', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    (global as unknown as { fetch: typeof fetchMock }).fetch = fetchMock;
  });
  // 1ª leitura: o próprio lembrete (não existe). Depois: aparelhos iOS e Android de Bruno.
  const devices = (ios: object | null, android: object | null) =>
    (getDoc as jest.Mock)
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => !!ios, data: () => ios })
      .mockResolvedValueOnce({ exists: () => !!android, data: () => android });

  test('envia na hora para os aparelhos da pessoa, sem nome quando anônimo', async () => {
    devices({ token: 'ExponentPushToken[abc]' }, { token: 'ExponentPushToken[def]' });
    fetchMock.mockResolvedValue({ ok: true });
    const res = await sendNudge({ ...base, anonymous: true, senderName: 'Ana' });
    expect(res.pushed).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    const msgs = JSON.parse(init.body);
    expect(msgs.map((m: { to: string }) => m.to)).toEqual([
      'ExponentPushToken[abc]',
      'ExponentPushToken[def]',
    ]);
    expect(msgs[0].title).toBe('Alguém da casa te lembrou');
    expect(msgs[0].body).toBe('Sobre: Internet (conta a pagar)');
    expect(msgs[0].data).toMatchObject({ kind: 'expense', refId: 'e1', houseId: 'h' });
  });

  test('com nome, o título mostra quem enviou', async () => {
    devices({ token: 'ExponentPushToken[abc]' }, null);
    fetchMock.mockResolvedValue({ ok: true });
    await sendNudge({ ...base, anonymous: false, senderName: 'Ana' });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)[0].title).toBe('Ana te lembrou');
  });

  test('pessoa sem notificação ativa: lembrete salvo, sem envio e sem erro', async () => {
    devices(
      { token: 'ExponentPushToken[abc]', notificationsEnabled: false },
      {
        token: 'local-android-bruno',
      },
    );
    const res = await sendNudge({ ...base, anonymous: false });
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.pushed).toBe(false);
  });

  test('falha no serviço de envio não desfaz o lembrete', async () => {
    devices({ token: 'ExponentPushToken[abc]' }, null);
    fetchMock.mockRejectedValue(new Error('offline'));
    const res = await sendNudge({ ...base, anonymous: false });
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(res.pushed).toBe(false);
  });
});

test('lê o toque na notificação de lembrete', () => {
  const response = {
    notification: {
      request: {
        content: { data: { nudgeId: 'n1', kind: 'task', refId: 'o1', houseId: 'h' } },
      },
    },
  };
  expect(extractNudgeFromNotification(response)).toEqual({
    nudgeId: 'n1',
    kind: 'task',
    refId: 'o1',
    houseId: 'h',
  });
  expect(
    extractNudgeFromNotification({ notification: { request: { content: { data: {} } } } }),
  ).toBeNull();
});
