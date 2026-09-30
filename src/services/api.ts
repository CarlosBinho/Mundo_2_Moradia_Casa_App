import { firestoreCommand, serialize } from './firestoreCommands';
import * as Crypto from 'expo-crypto';
import { auth } from '@/config/firebase';
export const newRequestId = () => Crypto.randomUUID();
export function requireUser(uid: string) {
  if (!auth.currentUser || auth.currentUser.uid !== uid)
    throw new Error('Entre novamente para continuar.');
}
export async function api<T>(operation: string, data: object = {}): Promise<T> {
  try {
    return serialize(await firestoreCommand(operation, JSON.parse(JSON.stringify(data)))) as T;
  } catch (error) {
    const e = error as { code?: string; message?: string };
    if (e.code === 'unavailable' || e.code === 'deadline-exceeded')
      throw new Error('Sem conexão com o serviço. Verifique a rede e tente novamente.');
    if (e.code === 'permission-denied')
      throw Object.assign(
        new Error('Sem permissão para esta operação. Reabra a tela e tente novamente.'),
        { code: e.code, cause: error },
      );
    throw Object.assign(new Error(e.message || 'Não foi possível concluir.'), {
      code: e.code,
      cause: error,
    });
  }
}
