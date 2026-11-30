import {
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  runTransaction,
  serverTimestamp,
  increment,
  Timestamp,
  DocumentData,
} from 'firebase/firestore';
import * as Crypto from 'expo-crypto';
import { auth, db } from '@/config/firebase';

const ref = (name: string, id: string) => doc(db, name, id);
const ensure = (ok: unknown, message: string): void => {
  if (!ok) throw new Error(message);
};
const cents = (n: number, positive = false) =>
  ensure(
    Number.isSafeInteger(n) && n >= (positive ? 1 : 0) && n <= 100000000000,
    'Valor inválido.',
  );
export function serialize(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, serialize(v)]));
  return value;
}
const list = async (name: string, field: string, value: string) =>
  (await getDocs(query(collection(db, name), where(field, '==', value)))).docs;
async function read(name: string, id: string) {
  const snap = await getDoc(ref(name, id));
  ensure(snap.exists(), 'Registro não encontrado.');
  return snap.data()!;
}
async function ensureNoPendingFinancials(houseId: string, userId: string) {
  const [expenseRows, splitRows] = await Promise.all([
    list('expenses', 'houseId', houseId),
    list('expense_splits', 'houseId', houseId),
  ]);
  const activeExpenses = new Map<string, DocumentData>();
  for (const row of expenseRows) {
    const e = row.data();
    if (!e.deleted && !e.editing) {
      activeExpenses.set(e.id as string, e);
    }
  }
  let owingCents = 0;
  let receivableCents = 0;
  for (const row of splitRows) {
    const s = row.data();
    if (s.active === false) continue;
    const exp = activeExpenses.get(s.expenseId as string);
    if (!exp) continue;
    const left = Math.max(0, (s.amountCents || 0) - (s.paidCents || 0));
    if (left <= 0) continue;
    if (s.memberId === userId) owingCents += left;
    if (exp.recipientId === userId && s.memberId !== userId) receivableCents += left;
  }
  ensure(
    owingCents === 0 && receivableCents === 0,
    owingCents > 0 && receivableCents > 0
      ? 'Você possui valores pendentes a pagar e a receber na casa. Regularize todas as pendências financeiras antes de continuar.'
      : owingCents > 0
        ? 'Você ainda possui despesas pendentes a pagar na casa. Quite suas pendências antes de continuar.'
        : 'Você ainda possui valores pendentes a receber na casa. Regularize os recebimentos antes de continuar.',
  );
}
function validateExpense(data: DocumentData, members: string[]) {
  ensure(
    typeof data.title === 'string' &&
      data.title.trim().length > 0 &&
      data.title.trim().length <= 100,
    'Título obrigatório, até 100 caracteres.',
  );
  cents(data.totalCents, true);
  const date = new Date(data.dateKey + 'T12:00:00Z');
  ensure(
    /^\d{4}-\d{2}-\d{2}$/.test(data.dateKey) &&
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === data.dateKey,
    'Data inválida.',
  );
  ensure(
    data.recipientId === null || members.includes(data.recipientId),
    'Recebedor não pertence à casa.',
  );
  ensure(Array.isArray(data.splits) && data.splits.length > 0, 'Selecione participantes.');
  const seen = new Set<string>();
  let total = 0;
  for (const split of data.splits) {
    ensure(
      members.includes(split.memberId) && !seen.has(split.memberId),
      'Participante inválido ou repetido.',
    );
    seen.add(split.memberId);
    cents(split.amountCents);
    total += split.amountCents;
    ensure(
      split.memberId !== data.recipientId || split.amountCents === 0,
      'Recebedor não paga a si próprio.',
    );
  }
  ensure(total <= data.totalCents, 'A divisão ultrapassa o total.');
}
export async function firestoreCommand(
  operation: string,
  data: DocumentData = {},
): Promise<unknown> {
  const uid = auth.currentUser?.uid;
  ensure(uid, 'Entre para continuar.');
  const userId = uid!;
  if (operation === 'saveProfile') {
    const name = String(data.displayName || '').trim(),
      phone = data.phone ? String(data.phone).replace(/\D/g, '') : null;
    ensure(name.length > 0 && name.length <= 80, 'Informe seu nome (até 80 caracteres).');
    ensure(phone === null || /^\d{10,15}$/.test(phone), 'Telefone inválido.');
    await runTransaction(db, async (tx) => {
      const r = ref('users', userId);
      await tx.get(r);
      tx.update(r, { displayName: name, phone });
    });
    return null;
  }
  if (operation === 'myHouse') {
    const lock = await getDoc(ref('user_houses', userId));
    if (lock.exists()) {
      const houseSnap = await getDoc(ref('houses', lock.data().houseId));
      return houseSnap.exists() ? houseSnap.data() : null;
    }
    const old = await list('memberships', 'userId', userId);
    ensure(
      old.length <= 1,
      'Mais de uma casa encontrada. O responsável precisa revisar os vínculos existentes.',
    );
    if (!old.length) return null;
    await runTransaction(db, async (tx) => {
      const r = ref('user_houses', userId);
      const s = await tx.get(r);
      if (!s.exists()) tx.set(r, { houseId: old[0].data().houseId });
    });
    return read('houses', old[0].data().houseId);
  }
  if (operation === 'members') {
    const rows = await list('memberships', 'houseId', data.houseId);
    return Promise.all(
      rows.map(async (row) => {
        const m = row.data();
        const snap = await getDoc(ref('users', m.userId));
        const p = snap.exists() ? snap.data() : {};
        const activeAccount = snap.exists() && p.displayName !== 'Conta excluída';
        return {
          ...m,
          displayName: p.displayName || 'Morador',
          phone: p.phone || null,
          activeAccount,
        };
      }),
    );
  }
  if (operation === 'house') return read('houses', data.houseId);
  if (operation === 'updateHouse') {
    const houseId = String(data.houseId || '');
    const name = String(data.name || '').trim();
    ensure(houseId.length > 0, 'Casa inválida.');
    ensure(name.length > 0 && name.length <= 50, 'Nome da casa obrigatório (até 50 caracteres).');
    await updateDoc(ref('houses', houseId), { name });
    return read('houses', houseId);
  }
  if (operation === 'checkNoPendingFinancials') {
    const lock = await getDoc(ref('user_houses', userId));
    if (lock.exists()) {
      await ensureNoPendingFinancials(lock.data().houseId as string, userId);
      return null;
    }
    const old = await list('memberships', 'userId', userId);
    for (const m of old) {
      await ensureNoPendingFinancials(m.data().houseId as string, userId);
    }
    return null;
  }
  if (operation === 'leaveHouse') {
    const houseId = String(data.houseId || '');
    ensure(houseId.length > 0, 'Casa inválida.');
    await ensureNoPendingFinancials(houseId, userId);
    const [taskDocs, occDocs] = await Promise.all([
      list('tasks', 'houseId', houseId),
      list('task_occurrences', 'houseId', houseId),
    ]);
    for (const taskDoc of taskDocs) {
      const t = taskDoc.data();
      if (t.active && Array.isArray(t.rotationOrder) && t.rotationOrder.includes(userId)) {
        const currentOrder = t.rotationOrder as string[];
        const currentIdx =
          typeof t.currentRotationIndex === 'number'
            ? Math.max(0, Math.min(t.currentRotationIndex, currentOrder.length - 1))
            : 0;
        const removedIdx = currentOrder.indexOf(userId);
        const nextRotation = currentOrder.filter((id: string) => id !== userId);

        if (nextRotation.length === 0) {
          await updateDoc(taskDoc.ref, {
            active: false,
            rotationOrder: [],
            currentRotationIndex: 0,
            updatedAt: serverTimestamp(),
          });
        } else {
          let nextIdx: number;
          if (removedIdx < currentIdx) {
            nextIdx = currentIdx - 1;
          } else if (removedIdx === currentIdx) {
            nextIdx = removedIdx % nextRotation.length;
          } else {
            nextIdx = currentIdx;
          }

          await updateDoc(taskDoc.ref, {
            rotationOrder: nextRotation,
            currentRotationIndex: nextIdx,
            updatedAt: serverTimestamp(),
          });

          const nextAssigneeId = nextRotation[nextIdx];
          for (const occDoc of occDocs) {
            const occ = occDoc.data();
            if (
              occ.taskId === taskDoc.id &&
              occ.assigneeId === userId &&
              (occ.status === 'pending' || occ.status === 'overdue')
            ) {
              await updateDoc(occDoc.ref, { assigneeId: nextAssigneeId });
            }
          }
        }
      }
    }
    await runTransaction(db, async (tx) => {
      const lockRef = ref('user_houses', userId);
      const memberRef = ref('memberships', `${userId}_${houseId}`);
      const houseRef = ref('houses', houseId);
      const [lockSnap, memberSnap, houseSnap] = await Promise.all([
        tx.get(lockRef),
        tx.get(memberRef),
        tx.get(houseRef),
      ]);
      ensure(lockSnap.exists() || memberSnap.exists(), 'Você não pertence a esta casa.');
      if (lockSnap.exists()) tx.delete(lockRef);
      if (memberSnap.exists()) tx.delete(memberRef);
      // Casas com contador: quem sai tira 1 e retira o próprio voto de exclusão.
      const h = houseSnap.exists() ? houseSnap.data() : null;
      if (memberSnap.exists() && h && typeof h.memberCount === 'number') {
        tx.update(houseRef, {
          memberCount: h.memberCount - 1,
          ...(Array.isArray(h.deleteApprovals)
            ? { deleteApprovals: h.deleteApprovals.filter((id: unknown) => id !== userId) }
            : {}),
        });
      }
    });
    return null;
  }
  if (operation === 'voteDeleteHouse') {
    const houseId = String(data.houseId || '');
    const approve = data.approve !== false;
    ensure(houseId.length > 0, 'Casa inválida.');
    const memberRows = await list('memberships', 'houseId', houseId);
    ensure(
      memberRows.some((r) => r.data().userId === userId),
      'Você não pertence a esta casa.',
    );
    const profiles = await Promise.all(
      memberRows.map(async (r) => {
        const uid = r.data().userId as string;
        const snap = await getDoc(ref('users', uid));
        const p = snap.exists() ? snap.data() : {};
        const activeAccount = snap.exists() && p.displayName !== 'Conta excluída';
        return { userId: uid, activeAccount };
      }),
    );
    const activeMemberIds = profiles.filter((p) => p.activeAccount).map((p) => p.userId);
    const houseRef = ref('houses', houseId);
    const houseSnap = await getDoc(houseRef);
    ensure(houseSnap.exists(), 'Casa não encontrada.');
    const houseData = houseSnap.data()!;
    const currentApprovals: string[] = Array.isArray(houseData.deleteApprovals)
      ? houseData.deleteApprovals.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    // As regras só deixam cada morador colocar ou tirar o próprio voto.
    const nextApprovals = approve
      ? Array.from(new Set([...currentApprovals, userId]))
      : currentApprovals.filter((id) => id !== userId);
    const changed =
      nextApprovals.length !== currentApprovals.length ||
      nextApprovals.some((id, i) => id !== currentApprovals[i]);
    if (changed) await updateDoc(houseRef, { deleteApprovals: nextApprovals });

    // Casas com contador: todos os moradores votaram. Casas antigas: todos com conta ativa.
    const allAgreed =
      approve &&
      (typeof houseData.memberCount === 'number'
        ? nextApprovals.length >= houseData.memberCount
        : activeMemberIds.length > 0 && activeMemberIds.every((id) => nextApprovals.includes(id)));

    if (!allAgreed) {
      return { deleted: false, deleteApprovals: nextApprovals };
    }

    const shoppingDocs = await list('shopping_items', 'houseId', houseId);
    for (const itemDoc of shoppingDocs) {
      await deleteDoc(itemDoc.ref).catch(() => {});
    }
    const taskDocs = await list('tasks', 'houseId', houseId);
    for (const taskDoc of taskDocs) {
      if (taskDoc.data().active) {
        await updateDoc(taskDoc.ref, { active: false, updatedAt: serverTimestamp() }).catch(
          () => {},
        );
      }
    }
    await runTransaction(db, async (tx) => {
      const lockRefs = memberRows.map((row) => ref('user_houses', row.data().userId as string));
      const lockSnaps = await Promise.all(lockRefs.map((r) => tx.get(r)));
      lockSnaps.forEach((snap, idx) => {
        if (snap.exists()) tx.delete(lockRefs[idx]);
      });
      for (const row of memberRows) {
        const mUid = row.data().userId as string;
        tx.delete(ref('memberships', `${mUid}_${houseId}`));
      }
      if (houseData.inviteCode) {
        tx.delete(ref('house_invites', houseData.inviteCode));
      }
      tx.delete(houseRef);
    });
    return { deleted: true, deleteApprovals: nextApprovals };
  }
  if (operation === 'listExpenses') {
    let rows = await list('expenses', 'houseId', data.houseId);
    const unfinished = rows.filter((r) => r.data().editing && r.data().authorId === userId);
    for (const row of unfinished) {
      const draft = row.data();
      if (draft.editPayload && draft.editOperation)
        await firestoreCommand(draft.editOperation, draft.editPayload);
    }
    if (unfinished.length) rows = await list('expenses', 'houseId', data.houseId);
    return rows
      .map((r) => r.data())
      .filter(
        (e) => !e.deleted && !e.editing && (!data.competence || e.competence === data.competence),
      )
      .sort((a, b) => b.date.toMillis() - a.date.toMillis());
  }
  if (operation === 'expenseDetail') {
    const expense = await read('expenses', data.expenseId);
    ensure(!expense.deleted, 'Despesa excluída.');
    ensure(!expense.editing, 'Despesa em edição. Aguarde a conclusão.');
    const [splits, payments] = await Promise.all([
      list('expense_splits', 'expenseId', data.expenseId),
      list('payments', 'expenseId', data.expenseId),
    ]);
    return {
      expense,
      splits: splits.map((r) => r.data()).filter((s) => s.active !== false),
      payments: payments
        .map((r) => r.data())
        .sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis()),
    };
  }
  ensure(
    typeof data.requestId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(data.requestId),
    'Identificador da operação inválido.',
  );
  const receipt = ref('operation_receipts', `${userId}_${operation}_${data.requestId}`);
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    JSON.stringify(data),
  );
  const saved = await getDoc(receipt);
  if (saved.exists()) {
    ensure(saved.data().hash === hash, 'Requisição repetida com dados diferentes.');
    return read(saved.data().collection, saved.data().targetId);
  }
  if (operation === 'createHouse' || operation === 'joinHouse') {
    const old = await list('memberships', 'userId', userId);
    ensure(!old.length, 'Você já pertence a uma casa.');
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const bytes = await Crypto.getRandomBytesAsync(6);
    const code =
      operation === 'createHouse'
        ? Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
        : String(data.code || '')
            .replace(/\s/g, '')
            .toUpperCase();
    ensure(/^[A-Z2-9]{6}$/.test(code), 'Código inválido.');
    if (operation === 'createHouse')
      ensure(
        typeof data.name === 'string' &&
          data.name.trim().length > 0 &&
          data.name.trim().length <= 50,
        'Nome da casa obrigatório (até 50 caracteres).',
      );
    const newHouse = doc(collection(db, 'houses'));
    const target = await runTransaction(db, async (tx) => {
      const done = await tx.get(receipt);
      if (done.exists()) {
        ensure(done.data().hash === hash, 'Requisição repetida com dados diferentes.');
        return done.data().targetId;
      }
      const lock = await tx.get(ref('user_houses', userId));
      ensure(!lock.exists(), 'Você já pertence a uma casa.');
      const invitation = await tx.get(ref('house_invites', code));
      ensure(
        operation === 'createHouse' ? !invitation.exists() : invitation.exists(),
        operation === 'createHouse'
          ? 'Código em uso. Tente novamente.'
          : 'Nenhuma casa encontrada com este código.',
      );
      const target = operation === 'createHouse' ? newHouse.id : invitation.data()!.houseId;
      if (operation === 'createHouse') {
        tx.set(newHouse, {
          id: target,
          name: data.name.trim(),
          inviteCode: code,
          createdBy: userId,
          createdAt: serverTimestamp(),
          memberCount: 1,
        });
        tx.set(ref('house_invites', code), {
          houseId: target,
          createdAt: serverTimestamp(),
          counted: true,
        });
      } else if (invitation.data()!.counted === true) {
        // Casa com contador de moradores: quem entra soma 1 (exigido pelas regras).
        tx.update(ref('houses', target), { memberCount: increment(1) });
      }
      tx.set(ref('user_houses', userId), { houseId: target });
      tx.set(ref('memberships', `${userId}_${target}`), {
        userId,
        houseId: target,
        joinedAt: serverTimestamp(),
        inviteCode: code,
      });
      tx.set(receipt, { uid: userId, operation, hash, collection: 'houses', targetId: target });
      return target;
    });
    return read('houses', target);
  }
  const expenseId = operation === 'createExpense' ? `${userId}_${data.requestId}` : data.expenseId;
  const expRef = ref('expenses', expenseId);
  if (operation === 'payment') {
    const paymentRef = ref('payments', `${userId}_${data.requestId}`),
      splitRef = ref('expense_splits', `${expenseId}_${data.payerId}`);
    await runTransaction(db, async (tx) => {
      const done = await tx.get(receipt);
      if (done.exists()) {
        ensure(done.data().hash === hash, 'Requisição repetida com dados diferentes.');
        return;
      }
      const [exp, split] = await Promise.all([tx.get(expRef), tx.get(splitRef)]);
      ensure(exp.exists() && split.exists(), 'Despesa ou participante não encontrado.');
      const e = exp.data()!,
        s = split.data()!;
      ensure(!e.deleted && !e.editing && s.active !== false, 'Despesa indisponível.');
      ensure(
        userId === data.payerId || userId === e.recipientId,
        'Apenas pagador ou recebedor pode registrar.',
      );
      ensure(
        Number.isSafeInteger(s.paidCents),
        'Despesa antiga: revisão administrativa necessária antes de registrar pagamentos.',
      );
      cents(data.amountCents, true);
      ensure(data.amountCents <= s.amountCents - s.paidCents, 'Pagamento maior que a pendência.');
      tx.set(paymentRef, {
        id: paymentRef.id,
        houseId: e.houseId,
        expenseId,
        payerId: data.payerId,
        recipientId: e.recipientId,
        amountCents: data.amountCents,
        registeredBy: userId,
        paidAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
      tx.update(splitRef, { paidCents: s.paidCents + data.amountCents });
      tx.update(expRef, {
        hasPayments: true,
        lastPaymentId: paymentRef.id,
        version: e.version + 1,
        updatedAt: serverTimestamp(),
      });
      tx.set(receipt, {
        uid: userId,
        operation,
        hash,
        collection: 'payments',
        targetId: paymentRef.id,
      });
    });
    return read('payments', paymentRef.id);
  }
  ensure(
    ['createExpense', 'updateExpense', 'deleteExpense'].includes(operation),
    'Operação desconhecida.',
  );
  const old = await getDoc(expRef);
  if (operation === 'deleteExpense') {
    await runTransaction(db, async (tx) => {
      const done = await tx.get(receipt);
      if (done.exists()) {
        ensure(done.data().hash === hash, 'Requisição repetida com dados diferentes.');
        return;
      }
      const s = await tx.get(expRef);
      ensure(s.exists(), 'Despesa não encontrada.');
      const e = s.data()!;
      ensure(e.authorId === userId, 'Apenas o autor pode excluir.');
      ensure(
        !e.editing && !e.deleted && e.version === data.expectedVersion,
        'Despesa alterada. Reabra a tela.',
      );
      tx.update(expRef, { deleted: true, version: e.version + 1, updatedAt: serverTimestamp() });
      tx.set(receipt, {
        uid: userId,
        operation,
        hash,
        collection: 'expenses',
        targetId: expenseId,
      });
    });
    return read('expenses', expenseId);
  }
  const existing = old.data();
  ensure(
    operation === 'createExpense' || (existing && existing.authorId === userId),
    'Apenas o autor pode editar.',
  );
  const previous = old.exists()
    ? (await list('expense_splits', 'expenseId', expenseId)).filter(
        (s) => s.data().active !== false,
      )
    : [];
  const houseId = existing?.houseId || data.houseId;
  const memberIds = (await list('memberships', 'houseId', houseId)).map((m) => m.data().userId);
  ensure(memberIds.includes(userId), 'Você não pertence a esta casa.');
  const paid = !!existing?.hasPayments;
  if (paid)
    ensure(
      data.splits === undefined && data.recipientId === undefined && data.totalCents === undefined,
      'Após pagamento, somente título e data podem mudar.',
    );
  const candidate: DocumentData = {
    ...existing,
    ...data,
    splits: data.splits || previous.map((s) => s.data()),
  };
  validateExpense(candidate, memberIds);
  // The editable draft and per-split counters let rules validate any number of
  // participants without trusting client sums or exceeding rules access limits.
  await runTransaction(db, async (tx) => {
    const s = await tx.get(expRef),
      e = s.data();
    if (e?.editing && e.editRequestId === data.requestId) {
      ensure(e.editHash === hash, 'Edição repetida com dados diferentes.');
      return;
    }
    ensure(!e?.deleted && !e?.editing, 'Despesa indisponível ou em edição.');
    ensure(
      operation === 'createExpense' ? !s.exists() : e?.version === data.expectedVersion,
      'Despesa alterada. Reabra a tela.',
    );
    const patch = {
      title: candidate.title.trim(),
      totalCents: candidate.totalCents,
      date: Timestamp.fromDate(new Date(candidate.dateKey + 'T12:00:00Z')),
      dateKey: candidate.dateKey,
      competence: candidate.dateKey.slice(0, 7),
      recipientId: candidate.recipientId,
      editing: true,
      editRequestId: data.requestId,
      editHash: hash,
      editOperation: operation,
      editPayload: data,
      version: (e?.version || 0) + 1,
      updatedAt: serverTimestamp(),
    };
    if (!s.exists())
      tx.set(expRef, {
        ...patch,
        id: expenseId,
        houseId,
        authorId: userId,
        deleted: false,
        hasPayments: false,
        allocationTotalCents: 0,
        splitCount: 0,
        lastSplitId: '',
        createdAt: serverTimestamp(),
      });
    else {
      ensure(
        Number.isSafeInteger(e?.allocationTotalCents),
        'Despesa antiga: revisão administrativa necessária antes de editar a divisão.',
      );
      tx.update(expRef, patch);
    }
  });
  if (!paid) {
    const desired = new Map<string, number>(
      candidate.splits.map((s: DocumentData) => [s.memberId, s.amountCents]),
    );
    const all = new Set([...previous.map((s) => s.data().memberId), ...desired.keys()]);
    for (const memberId of all)
      await runTransaction(db, async (tx) => {
        const splitRef = ref('expense_splits', `${expenseId}_${memberId}`);
        const [exp, split] = await Promise.all([tx.get(expRef), tx.get(splitRef)]);
        const e = exp.data()!,
          s = split.data();
        ensure(e.editing && e.editRequestId === data.requestId, 'Edição interrompida.');
        const active = desired.has(memberId),
          amount = desired.get(memberId) || 0,
          oldActive = split.exists() && s?.active !== false;
        if (split.exists() && s?.amountCents === amount && oldActive === active) return;
        tx.set(splitRef, {
          expenseId,
          houseId,
          memberId,
          amountCents: amount,
          paidCents: 0,
          active,
        });
        tx.update(expRef, {
          allocationTotalCents: e.allocationTotalCents + amount - (oldActive ? s!.amountCents : 0),
          splitCount: e.splitCount + Number(active) - Number(oldActive),
          lastSplitId: splitRef.id,
          version: e.version + 1,
          updatedAt: serverTimestamp(),
        });
      });
  }
  await runTransaction(db, async (tx) => {
    const [exp, done] = await Promise.all([tx.get(expRef), tx.get(receipt)]);
    if (done.exists()) {
      ensure(done.data().hash === hash, 'Requisição repetida com dados diferentes.');
      return;
    }
    const e = exp.data()!;
    ensure(e.editing && e.editRequestId === data.requestId, 'Edição interrompida.');
    tx.update(expRef, { editing: false, version: e.version + 1, updatedAt: serverTimestamp() });
    tx.set(receipt, { uid: userId, operation, hash, collection: 'expenses', targetId: expenseId });
  });
  return read('expenses', expenseId);
}
