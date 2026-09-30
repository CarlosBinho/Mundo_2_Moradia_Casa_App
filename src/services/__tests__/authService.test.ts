import { signInWithEmailAndPassword } from 'firebase/auth';
import { getDoc } from 'firebase/firestore';
import { signIn } from '../authService';

jest.mock('@/config/firebase', () => ({
  auth: {},
  db: {},
  firebaseDiagnostics: { mode: 'emulator', authEndpoint: 'http://192.168.1.10:9099' },
}));
jest.mock('../api', () => ({ api: jest.fn(), requireUser: jest.fn() }));
jest.mock('firebase/auth', () => ({ signInWithEmailAndPassword: jest.fn() }));
jest.mock('firebase/firestore', () => ({ doc: jest.fn(), getDoc: jest.fn(), Timestamp: class {} }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

test('preserva erro real de autenticação, identifica etapa e não consulta perfil após falha', async () => {
  const failure = Object.assign(new Error('Firebase: Error (auth/network-request-failed).'), {
    code: 'auth/network-request-failed',
  });
  jest.mocked(signInWithEmailAndPassword).mockRejectedValue(failure);
  await expect(signIn('existing@example.test', 'not-logged')).rejects.toMatchObject({
    code: failure.code,
    cause: failure,
    message: 'Sem conexão. Tente novamente.',
  });
  expect(getDoc).not.toHaveBeenCalled();
  expect(console.warn).toHaveBeenCalledWith(
    '[Moradia Auth]',
    expect.objectContaining({ stage: 'auth/signInWithEmailAndPassword', code: failure.code }),
  );
  expect(JSON.stringify(jest.mocked(console.warn).mock.calls)).not.toContain('not-logged');
  expect(JSON.stringify(jest.mocked(console.warn).mock.calls)).not.toContain(
    'existing@example.test',
  );
});

test('distingue falha de perfil de falha de login e preserva código Firestore', async () => {
  jest
    .mocked(signInWithEmailAndPassword)
    .mockResolvedValue({ user: { uid: 'existing-user' } } as never);
  const failure = Object.assign(new Error('Missing permissions'), { code: 'permission-denied' });
  jest.mocked(getDoc).mockRejectedValue(failure);
  await expect(signIn('existing@example.test', 'not-logged')).rejects.toMatchObject({
    code: failure.code,
    cause: failure,
  });
  expect(console.warn).toHaveBeenCalledWith(
    '[Moradia Auth]',
    expect.objectContaining({ stage: 'firestore/users:profile', code: failure.code }),
  );
});
