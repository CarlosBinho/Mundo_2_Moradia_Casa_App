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
  expense: 'conta a pagar',
  task: 'tarefa',
  shopping: 'compra',
};

/** Texto que a pessoa lembrada vê. `senderName` é ignorado em lembretes anônimos. */
export function describeNudge(
  nudge: Pick<Nudge, 'fromUserId' | 'kind' | 'title'>,
  senderName?: string,
): { title: string; body: string } {
  const who = nudge.fromUserId ? senderName || 'Alguém da casa' : 'Alguém da casa';
  return {
    title: `${who} te lembrou`,
    body: `Sobre: ${nudge.title} (${kindLabel[nudge.kind]})`,
  };
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const isExpoToken = (t: unknown): t is string =>
  typeof t === 'string' && /^Expo(nent)?PushToken\[.+\]$/.test(t);

/**
 * Notificação imediata no celular da pessoa, mesmo com o app fechado, pelo serviço de
 * envio do Expo (não precisa de servidor próprio). Melhor esforço: se a pessoa não tiver
 * notificações ativas, o lembrete continua salvo e aparece quando ela abrir o app.
 * Devolve quantos aparelhos receberam o envio.
 */
export async function pushNudge(
  toUserId: string,
  text: { title: string; body: string },
  data: Record<string, string>,
): Promise<number> {
  const tokens: string[] = [];
  for (const platform of ['ios', 'android']) {
    try {
      const snap = await getDoc(doc(db, 'device_tokens', `${toUserId}_${platform}`));
      const d = snap.exists() ? snap.data() : null;
      if (d && d.notificationsEnabled !== false && isExpoToken(d.token)) tokens.push(d.token);
    } catch {
      // Sem permissão ou sem rede: segue sem esse aparelho.
    }
  }
  if (tokens.length === 0) return 0;
  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(
        tokens.map((to) => ({
          to,
          title: text.title,
          body: text.body,
          sound: 'default',
          priority: 'high',
          data,
        })),
      ),
    });
    return res.ok ? tokens.length : 0;
  } catch {
    return 0;
  }
}

/** Lê o toque numa notificação de lembrete (para abrir a conta, tarefa ou compra). */
export function extractNudgeFromNotification(
  response: unknown,
): { nudgeId: string; kind: NudgeKind; refId: string; houseId: string } | null {
  const data = (
    response as { notification?: { request?: { content?: { data?: Record<string, unknown> } } } }
  )?.notification?.request?.content?.data;
  if (!data || typeof data.nudgeId !== 'string' || typeof data.refId !== 'string') return null;
  if (data.kind !== 'expense' && data.kind !== 'task' && data.kind !== 'shopping') return null;
  return {
    nudgeId: data.nudgeId,
    kind: data.kind,
    refId: data.refId,
    houseId: typeof data.houseId === 'string' ? data.houseId : '',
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
  /** Primeiro nome de quem envia, usado no texto quando não é anônimo. */
  senderName?: string;
}

/** Salva o lembrete (com o limite de um por dia) e avisa o celular da pessoa na hora. */
export async function sendNudge(p: SendNudgeParams): Promise<{ pushed: boolean }> {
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

  const fromUserId = p.anonymous ? null : p.fromUserId;
  const text = describeNudge({ fromUserId, kind: p.kind, title }, p.senderName);
  const devices = await pushNudge(p.toUserId, text, {
    nudgeId: id,
    kind: p.kind,
    refId: p.refId,
    houseId: p.houseId,
  });
  return { pushed: devices > 0 };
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
