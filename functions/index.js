'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { randomInt, createHash } = require('node:crypto');
const { requireValue, validateExpense, paymentPending } = require('./domain');
initializeApp();
const db = getFirestore();
const ref = (collection, id) => db.collection(collection).doc(id);
const now = () => Timestamp.now();
const serialize = (value) => {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, serialize(v)]));
  return value;
};
function id(value) {
  requireValue(
    typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value),
    'Identificador inválido.',
  );
  return value;
}
async function member(uid, houseId, transaction) {
  id(houseId);
  const doc = transaction
    ? await transaction.get(ref('memberships', `${uid}_${houseId}`))
    : await ref('memberships', `${uid}_${houseId}`).get();
  if (!doc.exists) throw new HttpsError('permission-denied', 'Você não pertence a esta casa.');
}
function requestKey(uid, operation, data) {
  id(data.requestId);
  return ref('operation_receipts', `${uid}_${operation}_${data.requestId}`);
}
function fingerprint(data) {
  const { requestId, ...payload } = data;
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}
async function command(uid, operation, data) {
  if (operation === 'saveProfile') {
    const name = String(data.displayName || '').trim();
    requireValue(name.length > 0 && name.length <= 80, 'Informe seu nome (até 80 caracteres).');
    const phone = data.phone ? String(data.phone).replace(/\D/g, '') : null;
    requireValue(phone === null || /^\d{10,15}$/.test(phone), 'Telefone inválido.');
    await ref('users', uid).set({ displayName: name, phone }, { merge: true });
    return null;
  }
  if (operation === 'myHouse') {
    const lock = await ref('user_houses', uid).get();
    if (!lock.exists) {
      const old = await db.collection('memberships').where('userId', '==', uid).limit(2).get();
      if (!old.empty)
        throw new HttpsError(
          'failed-precondition',
          'Vínculo antigo: execute a migração administrativa antes de continuar.',
        );
      return null;
    }
    return (await ref('houses', lock.data().houseId).get()).data();
  }
  if (operation === 'createHouse' || operation === 'joinHouse') {
    const receipt = requestKey(uid, operation, data);
    const hash = fingerprint(data);
    const houseRef = db.collection('houses').doc();
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const code =
      operation === 'createHouse'
        ? Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
        : String(data.code || '')
            .replace(/\s/g, '')
            .toUpperCase();
    requireValue(/^[A-Z2-9]{6}$/.test(code), 'Código inválido.');
    if (operation === 'createHouse')
      requireValue(
        typeof data.name === 'string' &&
          data.name.trim().length >= 1 &&
          data.name.trim().length <= 50,
        'Nome da casa obrigatório (até 50 caracteres).',
      );
    const houseId = await db.runTransaction(async (tx) => {
      const saved = await tx.get(receipt);
      if (saved.exists) {
        requireValue(saved.data().hash === hash, 'Requisição repetida com dados diferentes.');
        return saved.data().houseId;
      }
      const lock = await tx.get(ref('user_houses', uid));
      const old = await tx.get(db.collection('memberships').where('userId', '==', uid).limit(1));
      requireValue(!lock.exists && old.empty, 'Você já pertence a uma casa.');
      const invitation = await tx.get(ref('house_invites', code));
      let target;
      if (operation === 'createHouse') {
        requireValue(!invitation.exists, 'Código em uso. Tente novamente.');
        target = houseRef.id;
      } else {
        requireValue(invitation.exists, 'Nenhuma casa encontrada com este código.');
        target = invitation.data().houseId;
        requireValue((await tx.get(ref('houses', target))).exists, 'Casa não encontrada.');
      }
      const timestamp = now();
      if (operation === 'createHouse') {
        tx.create(houseRef, {
          id: target,
          name: data.name.trim(),
          inviteCode: code,
          createdBy: uid,
          createdAt: timestamp,
        });
        tx.create(ref('house_invites', code), { houseId: target, createdAt: timestamp });
      }
      tx.create(ref('memberships', `${uid}_${target}`), {
        userId: uid,
        houseId: target,
        joinedAt: timestamp,
      });
      tx.create(ref('user_houses', uid), { houseId: target });
      tx.create(receipt, { hash, houseId: target });
      return target;
    });
    return (await ref('houses', houseId).get()).data();
  }
  if (operation === 'members' || operation === 'house') {
    await member(uid, data.houseId);
    if (operation === 'house') return (await ref('houses', data.houseId).get()).data();
    const members = await db.collection('memberships').where('houseId', '==', data.houseId).get();
    return Promise.all(
      members.docs.map(async (m) => {
        const profile = (await ref('users', m.data().userId).get()).data() || {};
        return {
          ...m.data(),
          displayName: profile.displayName || 'Morador',
          phone: profile.phone || null,
        };
      }),
    );
  }
  if (operation === 'listExpenses') {
    await member(uid, data.houseId);
    requireValue(
      data.competence == null || /^\d{4}-(0[1-9]|1[0-2])$/.test(data.competence),
      'Mês inválido.',
    );
    let q = db
      .collection('expenses')
      .where('houseId', '==', data.houseId)
      .where('deleted', '==', false);
    if (data.competence) q = q.where('competence', '==', data.competence);
    return (await q.get()).docs
      .map((d) => d.data())
      .sort((a, b) => b.date.toMillis() - a.date.toMillis());
  }
  if (operation === 'expenseDetail') {
    const exp = await ref('expenses', id(data.expenseId)).get();
    requireValue(exp.exists, 'Despesa não encontrada.');
    await member(uid, exp.data().houseId);
    requireValue(!exp.data().deleted, 'Despesa excluída.');
    const splits = await db.collection('expense_splits').where('expenseId', '==', exp.id).get();
    const payments = await db.collection('payments').where('expenseId', '==', exp.id).get();
    return {
      expense: exp.data(),
      splits: splits.docs.map((d) => d.data()),
      payments: payments.docs
        .map((d) => d.data())
        .sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis()),
    };
  }
  if (
    operation === 'createExpense' ||
    operation === 'updateExpense' ||
    operation === 'deleteExpense' ||
    operation === 'payment'
  ) {
    const create = operation === 'createExpense';
    const expenseRef = create
      ? db.collection('expenses').doc()
      : ref('expenses', id(data.expenseId));
    const receipt = requestKey(uid, operation, data);
    const hash = fingerprint(data);
    return db.runTransaction(async (tx) => {
      const saved = await tx.get(receipt);
      if (saved.exists) {
        requireValue(saved.data().hash === hash, 'Requisição repetida com dados diferentes.');
        return saved.data().result;
      }
      const oldSnap = create ? null : await tx.get(expenseRef);
      requireValue(create || oldSnap.exists, 'Despesa não encontrada.');
      const old = oldSnap?.data();
      const houseId = create ? data.houseId : old.houseId;
      await member(uid, houseId, tx);
      requireValue(create || !old.deleted, 'Despesa excluída.');
      const timestamp = now();
      if (operation === 'payment') {
        const splitRef = ref('expense_splits', `${expenseRef.id}_${id(data.payerId)}`);
        const splitSnap = await tx.get(splitRef);
        requireValue(splitSnap.exists, 'Participante não encontrado.');
        const split = splitSnap.data();
        // Fail closed for historical records lacking a transactional paid counter.
        requireValue(
          Number.isSafeInteger(split.paidCents),
          'Despesa antiga: migração administrativa necessária.',
        );
        paymentPending(old, split, uid, data.amountCents);
        const paymentRef = db.collection('payments').doc();
        const result = {
          id: paymentRef.id,
          houseId,
          expenseId: expenseRef.id,
          payerId: data.payerId,
          recipientId: old.recipientId,
          amountCents: data.amountCents,
          registeredBy: uid,
          paidAt: timestamp,
          createdAt: timestamp,
        };
        tx.create(paymentRef, result);
        tx.update(splitRef, { paidCents: split.paidCents + data.amountCents });
        tx.update(expenseRef, {
          hasPayments: true,
          version: old.version + 1,
          updatedAt: timestamp,
        });
        tx.create(receipt, { hash, result });
        return result;
      }
      requireValue(create || old.authorId === uid, 'Apenas o autor pode editar ou excluir.');
      if (!create)
        requireValue(
          data.expectedVersion === old.version,
          'Despesa alterada. Reabra a tela antes de salvar.',
        );
      if (operation === 'deleteExpense') {
        const result = { ...old, deleted: true, version: old.version + 1, updatedAt: timestamp };
        tx.update(expenseRef, { deleted: true, version: result.version, updatedAt: timestamp });
        tx.create(receipt, { hash, result });
        return result;
      }
      const members = await tx.get(db.collection('memberships').where('houseId', '==', houseId));
      const previousSplits = create
        ? null
        : await tx.get(db.collection('expense_splits').where('expenseId', '==', expenseRef.id));
      const priorPayments = create
        ? null
        : await tx.get(db.collection('payments').where('expenseId', '==', expenseRef.id).limit(1));
      const paid = !create && (old.hasPayments || !priorPayments.empty);
      if (paid)
        requireValue(
          data.splits === undefined &&
            data.recipientId === undefined &&
            data.totalCents === undefined,
          'Após pagamento, somente título e data podem mudar.',
        );
      const candidate = create
        ? data
        : {
            ...old,
            ...data,
            splits: data.splits || previousSplits.docs.map((d) => d.data()),
            dateKey: data.dateKey || old.dateKey,
          };
      validateExpense(
        candidate,
        members.docs.map((m) => m.data().userId),
      );
      const result = {
        id: expenseRef.id,
        houseId,
        authorId: create ? uid : old.authorId,
        title: candidate.title.trim(),
        totalCents: candidate.totalCents,
        date: Timestamp.fromDate(new Date(candidate.dateKey + 'T12:00:00Z')),
        dateKey: candidate.dateKey,
        competence: candidate.dateKey.slice(0, 7),
        recipientId: candidate.recipientId,
        version: create ? 1 : old.version + 1,
        deleted: false,
        hasPayments: !!paid,
        createdAt: create ? timestamp : old.createdAt,
        updatedAt: timestamp,
      };
      tx.set(expenseRef, result);
      if (!paid) {
        if (previousSplits) for (const s of previousSplits.docs) tx.delete(s.ref);
        for (const s of candidate.splits)
          tx.set(ref('expense_splits', `${expenseRef.id}_${s.memberId}`), {
            expenseId: expenseRef.id,
            houseId,
            memberId: s.memberId,
            amountCents: s.amountCents,
            paidCents: 0,
          });
      }
      tx.create(receipt, { hash, result });
      return result;
    });
  }
  throw new HttpsError('invalid-argument', 'Operação desconhecida.');
}
exports.moradia = onCall({ region: 'us-central1', maxInstances: 5 }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre para continuar.');
  try {
    const { operation, data = {} } = request.data || {};
    return serialize(await command(request.auth.uid, operation, data));
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    if (error.code) throw new HttpsError('internal', 'Não foi possível concluir. Tente novamente.');
    throw new HttpsError('failed-precondition', error.message || 'Operação inválida.');
  }
});
