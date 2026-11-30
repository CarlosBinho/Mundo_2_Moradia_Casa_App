import {
  signInWithEmailAndPassword,
  deleteUser,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import { getDoc } from 'firebase/firestore';
import { auth } from '@/config/firebase';
import { api } from '../api';
import { signIn, deleteAccount } from '../authService';

jest.mock('@/config/firebase', () => ({
  auth: { currentUser: { uid: 'existing-user', email: 'existing@example.test' } },
  db: {},
  firebaseDiagnostics: { mode: 'emulator', authEndpoint: 'http://192.168.1.10:9099' },
}));
jest.mock('../api', () => ({ api: jest.fn(), requireUser: jest.fn() }));
jest.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: jest.fn(),
  deleteUser: jest.fn(),
  reauthenticateWithCredential: jest.fn(),
  EmailAuthProvider: { credential: jest.fn(() => 'mock-cred') },
}));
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

test('exclui conta anonimizando perfil e reautenticando quando senha é informada', async () => {
  jest.mocked(getDoc).mockResolvedValue({
    exists: () => true,
    data: () => ({ displayName: 'Ana', phone: '11999999999', createdAt: new Date() }),
  } as never);
  jest.mocked(api).mockResolvedValue(null);
  jest.mocked(deleteUser).mockResolvedValue(undefined);
  await deleteAccount('existing-user', 'minha-senha');
  expect(EmailAuthProvider.credential).toHaveBeenCalledWith('existing@example.test', 'minha-senha');
  expect(reauthenticateWithCredential).toHaveBeenCalledWith(auth.currentUser, 'mock-cred');
  expect(api).toHaveBeenCalledWith('saveProfile', { displayName: 'Conta excluída', phone: null });
  expect(deleteUser).toHaveBeenCalledWith(auth.currentUser);
});

test('sem login recente pede a senha antes de mexer em qualquer dado', async () => {
  const current = auth.currentUser as unknown as { metadata?: { lastSignInTime?: string } };
  current.metadata = { lastSignInTime: new Date(Date.now() - 60 * 60 * 1000).toUTCString() };
  jest.mocked(api).mockResolvedValue(null);
  await expect(deleteAccount('existing-user')).rejects.toMatchObject({
    code: 'auth/requires-recent-login',
  });
  expect(api).toHaveBeenCalledTimes(1);
  expect(api).toHaveBeenCalledWith('checkNoPendingFinancials');
  expect(deleteUser).not.toHaveBeenCalled();
  delete current.metadata;
});

test('sai da casa antes de anonimizar e excluir a conta', async () => {
  jest.mocked(getDoc).mockResolvedValue({
    exists: () => true,
    data: () => ({ displayName: 'Ana', phone: null, createdAt: new Date() }),
  } as never);
  jest.mocked(api).mockImplementation((async (op: string) =>
    op === 'myHouse' ? { id: 'casa-1' } : null) as never);
  jest.mocked(deleteUser).mockResolvedValue(undefined);
  await deleteAccount('existing-user', 'minha-senha');
  const ops = jest.mocked(api).mock.calls.map((c) => c[0]);
  expect(api).toHaveBeenCalledWith('leaveHouse', { houseId: 'casa-1' });
  expect(ops.indexOf('leaveHouse')).toBeLessThan(ops.indexOf('saveProfile'));
  expect(deleteUser).toHaveBeenCalled();
});

test('restaura perfil se exclusão exigir login recente', async () => {
  const current = auth.currentUser as unknown as { metadata?: { lastSignInTime?: string } };
  current.metadata = { lastSignInTime: new Date().toUTCString() };
  jest.mocked(getDoc).mockResolvedValue({
    exists: () => true,
    data: () => ({ displayName: 'Ana', phone: '11999999999', createdAt: new Date() }),
  } as never);
  jest.mocked(api).mockResolvedValue(null);
  const failure = Object.assign(new Error('Requires recent login'), {
    code: 'auth/requires-recent-login',
  });
  jest.mocked(deleteUser).mockRejectedValue(failure);
  await expect(deleteAccount('existing-user')).rejects.toMatchObject({
    code: 'auth/requires-recent-login',
    message: 'Por segurança, confirme sua senha para excluir a conta.',
  });
  expect(api).toHaveBeenLastCalledWith('saveProfile', {
    displayName: 'Ana',
    phone: '11999999999',
  });
  delete current.metadata;
});

test('bloqueia exclusão da conta quando há pendências financeiras na casa', async () => {
  jest
    .mocked(api)
    .mockRejectedValueOnce(
      new Error(
        'Você ainda possui despesas pendentes a pagar na casa. Quite suas pendências antes de continuar.',
      ),
    );
  await expect(deleteAccount('existing-user')).rejects.toThrow(
    'Você ainda possui despesas pendentes a pagar na casa.',
  );
  expect(deleteUser).not.toHaveBeenCalled();
});
