import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/config/firebase';
import { Nudge, NudgeKind } from '@/types/nudge';

const NUDGES_COLLECTION = 'nudges';

/** Erro específico: a pessoa já recebeu um lembrete sobre este item hoje. */
export class AlreadyNudgedError extends Error {
  constructor() {
    super('Essa pessoa já recebeu um lembrete sobre isso hoje.');
    this.name = 'AlreadyNudgedError';
  }
}

const pad = (n: number) => String(n).padStart(2, '0');
export const nudgeDayKey = (d: Date = new Date()) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;

/**
 * Um lembrete por pessoa, por item, por dia. O id não inclui quem enviou: assim o limite
 * vale para a casa toda e o lembrete anônimo não guarda a identidade de ninguém.
 */
export function buildNudgeId(toUserId: string, kind: NudgeKind, refId: string, day = new Date()) {
  return `${toUserId}_${kind}_${refId}_${nudgeDayKey(day)}`;
}

const kindLabel: Record<NudgeKind, string> = {
  expense: 'Conta a pagar',
  task: 'Tarefa',
  shopping: 'Compra',
};

/** Texto que a pessoa lembrada vê. `senderName` é ignorado em lembretes anônimos. */
export function describeNudge(
  nudge: Pick<Nudge, 'fromUserId' | 'kind' | 'title'>,
  senderName?: string,
): { title: string; body: string } {
  const who = nudge.fromUserId ? senderName || 'Alguém da casa' : 'Alguém da casa';
  return {
    title: `${who} lembrou você`,
    body: `${kindLabel[nudge.kind]}: ${nudge.title}`,
  };
}

export interface SendNudgeParams {
  houseId: string;
  fromUserId: string;
  toUserId: string;
  kind: NudgeKind;
  refId: string;
  title: string;
  /** true: a pessoa vê "Alguém da casa" e o remetente não é gravado. */
  anonymous: boolean;
}

export async function sendNudge(p: SendNudgeParams): Promise<void> {
  if (p.toUserId === p.fromUserId) throw new Error('Não é possível enviar um lembrete para você.');
  const title = p.title.trim().slice(0, 100);
  if (!title) throw new Error('Lembrete sem assunto.');

  const id = buildNudgeId(p.toUserId, p.kind, p.refId);
  const ref = doc(db, NUDGES_COLLECTION, id);
  const existing = await getDoc(ref);
  if (existing.exists()) throw new AlreadyNudgedError();

  try {
    await setDoc(ref, {
      id,
      houseId: p.houseId,
      toUserId: p.toUserId,
      fromUserId: p.anonymous ? null : p.fromUserId,
      kind: p.kind,
      refId: p.refId,
      title,
      createdAt: serverTimestamp(),
      seenAt: null,
    });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'unavailable' || code === 'deadline-exceeded')
      throw new Error('Sem conexão. Verifique a rede e tente novamente.');
    if (code === 'permission-denied')
      throw new Error('Não foi possível enviar o lembrete para esta pessoa.');
    throw e;
  }
}

const toDate = (v: unknown): Date =>
  v instanceof Timestamp ? v.toDate() : v instanceof Date ? v : new Date();

/** Acompanha em tempo real os lembretes ainda não vistos do usuário nesta casa. */
export function subscribeNudges(
  userId: string,
  houseId: string,
  onData: (nudges: Nudge[], added: Nudge[]) => void,
  onError?: (e: Error) => void,
): () => void {
  const q = query(
    collection(db, NUDGES_COLLECTION),
    where('toUserId', '==', userId),
    where('seenAt', '==', null),
  );
  let first = true;
  return onSnapshot(
    q,
    (snap) => {
      const parse = (id: string, d: Record<string, unknown>): Nudge => ({
        id,
        houseId: d.houseId as string,
        toUserId: d.toUserId as string,
        fromUserId: (d.fromUserId as string | null) ?? null,
        kind: d.kind as NudgeKind,
        refId: d.refId as string,
        title: (d.title as string) || '',
        createdAt: toDate(d.createdAt),
        seenAt: null,
      });
      const all = snap.docs
        .map((x) => parse(x.id, x.data()))
        .filter((n) => n.houseId === houseId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      // Só os que chegaram com o app aberto contam como "novos" (para o aviso na hora).
      const added = first
        ? []
        : snap
            .docChanges()
            .filter((c) => c.type === 'added')
            .map((c) => parse(c.doc.id, c.doc.data()))
            .filter((n) => n.houseId === houseId);
      first = false;
      onData(all, added);
    },
    (e) => onError?.(e),
  );
}

export async function markNudgeSeen(nudgeId: string): Promise<void> {
  await updateDoc(doc(db, NUDGES_COLLECTION, nudgeId), { seenAt: serverTimestamp() });
}
