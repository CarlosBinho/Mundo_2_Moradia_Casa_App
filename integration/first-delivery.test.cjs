const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { initializeApp, deleteApp } = require('firebase/app');
const {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signOut,
  signInWithEmailAndPassword,
} = require('firebase/auth');
const {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  setDoc,
  getDoc,
  collection,
  getDocs,
  serverTimestamp,
  terminate,
} = require('firebase/firestore');
const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST)
  throw new Error('Execute apenas com npm run test:integration (emuladores).');
const projectId = 'demo-moradia';
const apps = [];
async function account(label) {
  const app = initializeApp(
    { apiKey: 'demo-key', projectId, appId: 'demo-app' },
    label + randomUUID(),
  );
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const email = `${label}-${randomUUID()}@example.test`,
    password = 'Demo-only-123!';
  const user = (await createUserWithEmailAndPassword(auth, email, password)).user;
  await setDoc(doc(db, 'users', user.uid), {
    uid: user.uid,
    displayName: label,
    email: user.email,
    phone: null,
    createdAt: serverTimestamp(),
  });
  const token = await user.getIdToken();
  return { app, auth, db, user, email, password, token };
}
async function call(a, operation, data = {}) {
  const response = await fetch(`http://127.0.0.1:5001/${projectId}/us-central1/moradia`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(a ? { Authorization: `Bearer ${a.token}` } : {}),
    },
    body: JSON.stringify({ data: { operation, data } }),
  });
  const body = await response.json();
  if (body.error) throw new Error(body.error.message);
  return body.result;
}
after(async () => {
  for (const app of apps) {
    await terminate(getFirestore(app));
    await deleteApp(app);
  }
});
test('primeira entrega com Auth, Functions, Firestore e regras reais dos emuladores', async (t) => {
  const A = await account('Ana'),
    B = await account('Bruno'),
    C = await account('Camila'),
    D = await account('OutraCasa');
  let house, expense;
  await t.test('requisição sem autenticação negada', async () =>
    assert.rejects(call(null, 'myHouse')),
  );
  await t.test('login inválido negado e login válido', async () => {
    await signOut(D.auth);
    await assert.rejects(signInWithEmailAndPassword(D.auth, D.email, 'errada'));
    await signInWithEmailAndPassword(D.auth, D.email, D.password);
    D.token = await D.auth.currentUser.getIdToken();
  });
  await t.test('criar casa e repetir mesma requisição', async () => {
    const data = { name: 'Aurora', requestId: randomUUID() };
    house = await call(A, 'createHouse', data);
    assert.equal((await call(A, 'createHouse', data)).id, house.id);
  });
  await t.test('entrada por código normalizado', async () => {
    await call(B, 'joinHouse', {
      code: ' ' + house.inviteCode.toLowerCase() + ' ',
      requestId: randomUUID(),
    });
    await call(C, 'joinHouse', { code: house.inviteCode, requestId: randomUUID() });
    assert.equal((await call(A, 'members', { houseId: house.id })).length, 3);
  });
  await t.test('não pode criar segunda casa', async () =>
    assert.rejects(call(A, 'createHouse', { name: 'Segunda', requestId: randomUUID() })),
  );
  await t.test('convite inexistente negado', async () =>
    assert.rejects(call(D, 'joinHouse', { code: 'ZZZZZZ', requestId: randomUUID() })),
  );
  await t.test('outra casa sem acesso', async () => {
    await call(D, 'createHouse', { name: 'Outra', requestId: randomUUID() });
    await assert.rejects(call(D, 'members', { houseId: house.id }));
  });
  const draft = () => ({
    houseId: house.id,
    title: 'Supermercado',
    dateKey: '2026-09-24',
    totalCents: 18000,
    recipientId: A.user.uid,
    splits: [
      { memberId: A.user.uid, amountCents: 0 },
      { memberId: B.user.uid, amountCents: 5000 },
      { memberId: C.user.uid, amountCents: 7000 },
    ],
    requestId: randomUUID(),
  });
  await t.test('despesa desigual persistida e idempotente', async () => {
    const data = draft();
    expense = await call(A, 'createExpense', data);
    assert.equal((await call(A, 'createExpense', data)).id, expense.id);
    assert.equal((await call(B, 'expenseDetail', { expenseId: expense.id })).splits.length, 3);
  });
  await t.test('valores e participantes inválidos rejeitados', async () => {
    await assert.rejects(call(A, 'createExpense', { ...draft(), totalCents: 1 }));
    await assert.rejects(call(A, 'createExpense', { ...draft(), recipientId: D.user.uid }));
    await assert.rejects(call(A, 'createExpense', { ...draft(), totalCents: 1.5 }));
  });
  await t.test('outra casa não consulta despesa', async () =>
    assert.rejects(call(D, 'expenseDetail', { expenseId: expense.id })),
  );
  await t.test('terceiro não confirma pagamento de outro', async () =>
    assert.rejects(
      call(C, 'payment', {
        expenseId: expense.id,
        payerId: B.user.uid,
        amountCents: 2000,
        requestId: randomUUID(),
      }),
    ),
  );
  await t.test('pagamento parcial idempotente', async () => {
    const p = {
      expenseId: expense.id,
      payerId: B.user.uid,
      amountCents: 2000,
      requestId: randomUUID(),
    };
    const first = await call(B, 'payment', p);
    assert.equal((await call(B, 'payment', p)).id, first.id);
    const d = await call(A, 'expenseDetail', { expenseId: expense.id });
    assert.equal(d.splits.find((s) => s.memberId === B.user.uid).paidCents, 2000);
    assert.equal(d.payments.length, 1);
  });
  await t.test('concorrência não paga além do restante', async () => {
    const results = await Promise.allSettled(
      [1, 2].map(() =>
        call(A, 'payment', {
          expenseId: expense.id,
          payerId: B.user.uid,
          amountCents: 2500,
          requestId: randomUUID(),
        }),
      ),
    );
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    const d = await call(A, 'expenseDetail', { expenseId: expense.id });
    assert.equal(d.splits.find((s) => s.memberId === B.user.uid).paidCents, 4500);
  });
  await t.test('edição após pagamento bloqueia divisão e permite data', async () => {
    const d = (await call(A, 'expenseDetail', { expenseId: expense.id })).expense;
    await assert.rejects(
      call(A, 'updateExpense', {
        expenseId: expense.id,
        expectedVersion: d.version,
        splits: draft().splits,
        requestId: randomUUID(),
      }),
    );
    expense = await call(A, 'updateExpense', {
      expenseId: expense.id,
      expectedVersion: d.version,
      title: 'Produtos de limpeza',
      dateKey: '2026-08-31',
      requestId: randomUUID(),
    });
    assert.equal(expense.competence, '2026-08');
  });
  await t.test('versão antiga rejeitada e não autor rejeitado', async () => {
    await assert.rejects(
      call(A, 'updateExpense', {
        expenseId: expense.id,
        expectedVersion: 1,
        title: 'Outra',
        requestId: randomUUID(),
      }),
    );
    await assert.rejects(
      call(B, 'deleteExpense', {
        expenseId: expense.id,
        expectedVersion: expense.version,
        requestId: randomUUID(),
      }),
    );
  });
  await t.test('consulta por mês e pendências antigas', async () => {
    assert.equal(
      (await call(B, 'listExpenses', { houseId: house.id, competence: '2026-09' })).length,
      0,
    );
    assert.equal(
      (await call(B, 'listExpenses', { houseId: house.id, competence: '2026-08' })).length,
      1,
    );
    assert.equal((await call(B, 'listExpenses', { houseId: house.id })).length, 1);
  });
  await t.test('pagamento direto exige próprio pagador', async () => {
    const e = await call(A, 'createExpense', { ...draft(), recipientId: null });
    await assert.rejects(
      call(A, 'payment', {
        expenseId: e.id,
        payerId: B.user.uid,
        amountCents: 5000,
        requestId: randomUUID(),
      }),
    );
    const p = await call(B, 'payment', {
      expenseId: e.id,
      payerId: B.user.uid,
      amountCents: 5000,
      requestId: randomUUID(),
    });
    assert.equal(p.recipientId, null);
  });
  await t.test('exclusão lógica preserva registros e impede novo pagamento', async () => {
    await call(A, 'deleteExpense', {
      expenseId: expense.id,
      expectedVersion: expense.version,
      requestId: randomUUID(),
    });
    assert.equal(
      (await call(A, 'listExpenses', { houseId: house.id, competence: '2026-08' })).length,
      0,
    );
    await assert.rejects(
      call(B, 'payment', {
        expenseId: expense.id,
        payerId: B.user.uid,
        amountCents: 1,
        requestId: randomUUID(),
      }),
    );
  });
  await t.test('regras impedem bypass do backend e leitura entre casas', async () => {
    await assertFails(
      setDoc(doc(B.db, 'memberships', `${B.user.uid}_forged`), {
        userId: B.user.uid,
        houseId: 'forged',
      }),
    );
    await assertFails(
      setDoc(doc(B.db, 'expense_splits', 'forged'), {
        expenseId: expense.id,
        memberId: B.user.uid,
        amountCents: 0,
      }),
    );
    await assertFails(
      setDoc(doc(B.db, 'payments', 'forged'), {
        expenseId: expense.id,
        amountCents: 1,
        registeredBy: B.user.uid,
      }),
    );
    await assertFails(getDoc(doc(D.db, 'expenses', expense.id)));
    await assertFails(getDoc(doc(D.db, 'expense_splits', `${expense.id}_${B.user.uid}`)));
    await assertFails(getDocs(collection(B.db, 'house_invites')));
    await assertFails(getDoc(doc(D.db, 'users', A.user.uid)));
  });
  await t.test('sessão nova recupera casa e despesas', async () => {
    await signOut(B.auth);
    await signInWithEmailAndPassword(B.auth, B.email, B.password);
    B.token = await B.auth.currentUser.getIdToken();
    assert.equal((await call(B, 'myHouse')).id, house.id);
    assert.ok((await call(B, 'listExpenses', { houseId: house.id })).length > 0);
  });
});
