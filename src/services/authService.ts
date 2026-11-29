import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as logout,
  sendPasswordResetEmail,
  updateProfile as authProfile,
  deleteUser as removeUser,
  reauthenticateWithCredential,
  EmailAuthProvider,
  onAuthStateChanged as observe,
  User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { auth, db, firebaseDiagnostics } from '@/config/firebase';
import { User, UserProfile } from '@/types/user';
import { api, requireUser } from './api';
import { unlinkDeviceOnLogout } from './notificationService';
let registration: Promise<User> | null = null;
function message(error: unknown, stage: string) {
  const e = error as { code?: string; message?: string };
  const messages: Record<string, string> = {
    'auth/email-already-in-use': 'Este e-mail já está cadastrado.',
    'auth/invalid-email': 'E-mail inválido.',
    'auth/weak-password': 'Use uma senha com pelo menos 6 caracteres.',
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'Senha incorreta.',
    'auth/requires-recent-login': 'Por segurança, confirme sua senha para excluir a conta.',
    'auth/too-many-requests': 'Muitas tentativas. Tente novamente mais tarde.',
    'auth/network-request-failed': 'Sem conexão. Tente novamente.',
    'auth/operation-not-allowed': 'Ative E-mail/senha no Firebase Authentication.',
  };
  // Preserve the original code/cause; log no credentials, tokens or request payloads.
  if (__DEV__) console.warn('[Moradia Auth]', { stage, code: e.code, ...firebaseDiagnostics });
  return Object.assign(
    new Error(messages[e.code || ''] || e.message || 'Não foi possível concluir.'),
    {
      code: e.code,
      cause: error,
    },
  );
}
async function profile(f: FirebaseUser): Promise<User> {
  const r = doc(db, 'users', f.uid);
  let snapshot = await getDoc(r);
  if (!snapshot.exists()) {
    // Recover accounts whose Auth creation succeeded but profile persistence failed.
    await setDoc(r, {
      uid: f.uid,
      displayName: f.displayName || f.email?.split('@')[0] || 'Morador',
      email: f.email,
      phone: null,
      createdAt: serverTimestamp(),
    });
    snapshot = await getDoc(r);
  }
  const d = snapshot.data()!;
  return {
    uid: f.uid,
    displayName: d.displayName,
    email: f.email || '',
    phone: d.phone || null,
    createdAt: d.createdAt instanceof Timestamp ? d.createdAt.toDate() : new Date(),
  };
}
export async function signUp(email: string, password: string, displayName: string): Promise<User> {
  if (!displayName.trim() || displayName.trim().length > 80)
    throw new Error('Informe seu nome (até 80 caracteres).');
  registration = (async () => {
    const c = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await authProfile(c.user, { displayName: displayName.trim() });
    return profile(c.user);
  })();
  try {
    return await registration;
  } catch (e) {
    throw message(e, 'auth/createAccount-or-profile');
  } finally {
    registration = null;
  }
}
export async function signIn(email: string, password: string): Promise<User> {
  let stage = 'auth/signInWithEmailAndPassword';
  try {
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    stage = 'firestore/users:profile';
    return await profile(credential.user);
  } catch (e) {
    throw message(e, stage);
  }
}
export async function signOut() {
  const uid = auth.currentUser?.uid;
  if (uid) {
    await unlinkDeviceOnLogout(uid).catch(() => {});
  }
  await logout(auth);
}
export async function resetPassword(email: string) {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (e) {
    throw message(e, 'auth/sendPasswordResetEmail');
  }
}
export async function getCurrentUser() {
  return auth.currentUser ? profile(auth.currentUser) : null;
}
export function onAuthStateChanged(
  callback: (user: User | null) => void,
  onError?: (error: Error) => void,
) {
  let active = true,
    version = 0;
  const stop = observe(auth, async (f) => {
    const generation = ++version;
    try {
      const u = f ? (registration ? await registration : await profile(f)) : null;
      if (active && generation === version) callback(u);
    } catch (e) {
      if (active && generation === version) {
        callback(null);
        onError?.(message(e, 'auth/session-or-firestore-profile'));
      }
    }
  });
  return () => {
    active = false;
    version++;
    stop();
  };
}
export async function updateProfile(uid: string, data: Partial<UserProfile>) {
  requireUser(uid);
  const u = await getCurrentUser();
  await api('saveProfile', {
    displayName: data.displayName ?? u?.displayName,
    phone: data.phone === undefined ? u?.phone : data.phone,
  });
  if (data.displayName && auth.currentUser)
    await authProfile(auth.currentUser, { displayName: data.displayName });
}
// O Firebase exige login recente (cerca de 5 minutos) para excluir a conta.
const RECENT_LOGIN_MS = 4 * 60 * 1000;
function recentlySignedIn(u: FirebaseUser) {
  const last = Date.parse(u.metadata?.lastSignInTime || '');
  return Number.isFinite(last) && Date.now() - last < RECENT_LOGIN_MS;
}
export async function deleteAccount(uid: string, password?: string) {
  requireUser(uid);
  const currentUser = auth.currentUser!;
  let stage = 'firestore/expenses:checkNoPendingFinancials';
  try {
    await api('checkNoPendingFinancials');
    stage = 'auth/reauthenticate';
    if (password !== undefined) {
      if (!password) throw new Error('Informe sua senha para confirmar a exclusão.');
      if (!currentUser.email) throw new Error('E-mail da conta não encontrado.');
      const credential = EmailAuthProvider.credential(currentUser.email, password);
      await reauthenticateWithCredential(currentUser, credential);
    } else if (!recentlySignedIn(currentUser)) {
      // Pede a senha antes de mexer em qualquer dado: a pessoa sai da casa logo abaixo.
      throw Object.assign(new Error('Requires recent login'), {
        code: 'auth/requires-recent-login',
      });
    }
    const previous = await getCurrentUser().catch(() => null);
    // Sai da casa antes de excluir: libera o rodízio das tarefas e não deixa uma conta
    // excluída na divisão das próximas despesas.
    stage = 'firestore/houses:leaveHouse';
    const house = await api<{ id: string } | null>('myHouse');
    if (house) await api('leaveHouse', { houseId: house.id });
    await unlinkDeviceOnLogout(uid).catch(() => {});
    stage = 'firestore/users:anonymize';
    await api('saveProfile', { displayName: 'Conta excluída', phone: null }).catch(() => {});
    stage = 'auth/deleteUser';
    try {
      await removeUser(currentUser);
    } catch (err) {
      if (previous) {
        await api('saveProfile', {
          displayName: previous.displayName,
          phone: previous.phone,
        }).catch(() => {});
      }
      throw err;
    }
  } catch (e) {
    throw message(e, stage);
  }
}
