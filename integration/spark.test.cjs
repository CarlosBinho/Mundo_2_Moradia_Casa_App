const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const crypto = require('node:crypto');
const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
const {
  doc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  Timestamp,
} = require('firebase/firestore');
const babel = require('@babel/core');
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST.endsWith(':8085'))
  throw new Error('Use somente o emulador isolado na porta 8085.');
const project = 'demo-moradia-spark-check';
const compiled = babel.transformSync(
  fs.readFileSync(path.join(__dirname, '../src/services/firestoreCommands.ts'), 'utf8'),
  {
    filename: 'firestoreCommands.ts',
    babelrc: false,
    configFile: false,
    plugins: [['@babel/plugin-transform-typescript'], ['@babel/plugin-transform-modules-commonjs']],
  },
).code;
let env;
function client(uid, interruptAt) {
  const db = env.authenticatedContext(uid, { email: uid + '@example.test' }).firestore();
  const m = new Module(path.join(__dirname, 'spark-command.cjs'), module);
  m.paths = module.paths;
  const normal = m.require.bind(m);
  let transactionCount = 0;
  m.require = (name) =>
    name === 'firebase/firestore' && interruptAt
      ? {
          ...normal(name),
          runTransaction: (...args) => {
            transactionCount++;
            if (transactionCount === interruptAt)
              return Promise.reject(new Error('Interrupção de rede simulada'));
            return normal(name).runTransaction(...args);
          },
        }
      : name === '@/config/firebase'
        ? { db, auth: { currentUser: { uid } } }
        : name === 'expo-crypto'
          ? {
              getRandomBytesAsync: async (n) => new Uint8Array(crypto.randomBytes(n)),
              CryptoDigestAlgorithm: { SHA256: 'sha256' },
              digestStringAsync: async (_, v) =>
                crypto.createHash('sha256').update(v).digest('hex'),
            }
          : normal(name);
  m._compile(compiled, path.join(__dirname, 'spark-command.cjs'));
  return { db, run: (operation, data = {}) => m.exports.firestoreCommand(operation, data) };
}
after(async () => {
  if (env) await env.cleanup();
});
test('Firestore gratuito: fluxo completo e proteção contra adulteração', async (t) => {
  env = await initializeTestEnvironment({
    projectId: project,
    firestore: {
      host: '127.0.0.1',
      port: 8085,
      rules: fs.readFileSync(path.join(__dirname, '../firestore.rules'), 'utf8'),
    },
  });
  await env.withSecurityRulesDisabled(async (c) => {
    for (const uid of ['ana', 'bruno', 'camila', 'outro'])
      await setDoc(doc(c.firestore(), 'users', uid), {
        uid,
        email: uid + '@example.test',
        displayName: uid,
        phone: null,
        createdAt: serverTimestamp(),
      });
  });
  const a = client('ana'),
    b = client('bruno'),
    c = client('camila'),
    d = client('outro');
  let h, e;
  await t.test('cria casa e repete envio sem duplicar', async () => {
    assert.equal(await a.run('myHouse'), null);
    h = await a.run('createHouse', { name: 'Casa', requestId: 'house1' });
    assert.equal((await a.run('createHouse', { name: 'Casa', requestId: 'house1' })).id, h.id);
  });
  await t.test('entra por convite e lista perfis de moradores', async () => {
    await b.run('joinHouse', { code: h.inviteCode, requestId: 'join1' });
    await c.run('joinHouse', { code: h.inviteCode, requestId: 'join1' });
    assert.equal((await a.run('members', { houseId: h.id })).length, 3);
    assert.equal((await b.run('myHouse')).id, h.id);
  });
  await t.test('impede segunda casa e alteração do vínculo', async () => {
    await assert.rejects(a.run('createHouse', { name: 'Outra', requestId: 'house2' }));
    await assertFails(updateDoc(doc(a.db, 'user_houses', 'ana'), { houseId: 'outra' }));
  });
  await t.test('cria divisão desigual, recebedor zerado e histórico', async () => {
    e = await a.run('createExpense', {
      houseId: h.id,
      title: 'Supermercado',
      totalCents: 10000,
      dateKey: '2026-08-15',
      recipientId: 'ana',
      splits: [
        { memberId: 'ana', amountCents: 0 },
        { memberId: 'bruno', amountCents: 6000 },
        { memberId: 'camila', amountCents: 4000 },
      ],
      requestId: 'expense1',
    });
    assert.equal(e.allocationTotalCents, 10000);
    assert.equal(e.editing, false);
    assert.equal((await a.run('listExpenses', { houseId: h.id, competence: '2026-08' })).length, 1);
    assert.equal((await a.run('listExpenses', { houseId: h.id, competence: '2026-09' })).length, 0);
  });
  await t.test('impede leitura e alteração por pessoa de outra casa', async () => {
    await assert.rejects(d.run('expenseDetail', { expenseId: e.id }));
    await assertFails(updateDoc(doc(d.db, 'expenses', e.id), { title: 'Invadido' }));
  });
  await t.test('impede falso total e pagamento sem atualizar saldo', async () => {
    await assertFails(
      updateDoc(doc(a.db, 'expenses', e.id), {
        allocationTotalCents: 0,
        version: e.version + 1,
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(updateDoc(doc(b.db, 'expense_splits', e.id + '_bruno'), { paidCents: 6000 }));
    await assertFails(
      setDoc(doc(b.db, 'payments', 'fake'), {
        id: 'fake',
        houseId: h.id,
        expenseId: e.id,
        payerId: 'bruno',
        recipientId: 'ana',
        amountCents: 6000,
        registeredBy: 'bruno',
        paidAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      }),
    );
  });
  await t.test('pagamento parcial, concorrência e idempotência', async () => {
    await b.run('payment', {
      expenseId: e.id,
      payerId: 'bruno',
      amountCents: 2000,
      requestId: 'p1',
    });
    await b.run('payment', {
      expenseId: e.id,
      payerId: 'bruno',
      amountCents: 2000,
      requestId: 'p1',
    });
    const attempts = await Promise.allSettled([
      b.run('payment', { expenseId: e.id, payerId: 'bruno', amountCents: 3000, requestId: 'p2' }),
      a.run('payment', { expenseId: e.id, payerId: 'bruno', amountCents: 3000, requestId: 'p3' }),
    ]);
    assert.equal(attempts.filter((x) => x.status === 'fulfilled').length, 1);
    const detail = await a.run('expenseDetail', { expenseId: e.id });
    assert.equal(detail.payments.length, 2);
    assert.equal(detail.splits.find((s) => s.memberId === 'bruno').paidCents, 5000);
  });
  await t.test('bloqueia terceiro e excesso de pagamento', async () => {
    await assert.rejects(
      c.run('payment', { expenseId: e.id, payerId: 'bruno', amountCents: 100, requestId: 'bad1' }),
    );
    await assert.rejects(
      b.run('payment', { expenseId: e.id, payerId: 'bruno', amountCents: 1001, requestId: 'bad2' }),
    );
  });
  await t.test('autor pode editar título após pagamento, outro morador não', async () => {
    e = (await a.run('expenseDetail', { expenseId: e.id })).expense;
    await assert.rejects(
      b.run('updateExpense', {
        expenseId: e.id,
        title: 'Outro',
        expectedVersion: e.version,
        requestId: 'editbad',
      }),
    );
    await assert.rejects(
      a.run('updateExpense', {
        expenseId: e.id,
        totalCents: 500,
        expectedVersion: e.version,
        requestId: 'editbad2',
      }),
    );
    e = await a.run('updateExpense', {
      expenseId: e.id,
      title: 'Mercado agosto',
      expectedVersion: e.version,
      requestId: 'editok',
    });
    assert.equal(e.title, 'Mercado agosto');
  });
  await t.test('edita divisão antes de pagamentos e aceita ninguém receber', async () => {
    let direct = await a.run('createExpense', {
      houseId: h.id,
      title: 'Limpeza',
      totalCents: 3000,
      dateKey: '2026-09-10',
      recipientId: null,
      splits: [
        { memberId: 'ana', amountCents: 1000 },
        { memberId: 'bruno', amountCents: 2000 },
      ],
      requestId: 'direct1',
    });
    direct = await a.run('updateExpense', {
      expenseId: direct.id,
      title: 'Produtos',
      totalCents: 4000,
      recipientId: null,
      splits: [
        { memberId: 'ana', amountCents: 500 },
        { memberId: 'camila', amountCents: 3000 },
      ],
      expectedVersion: direct.version,
      requestId: 'directedit',
    });
    const detail = await a.run('expenseDetail', { expenseId: direct.id });
    assert.equal(detail.splits.length, 2);
    assert.equal(direct.allocationTotalCents, 3500);
    await assert.rejects(
      b.run('payment', {
        expenseId: direct.id,
        payerId: 'camila',
        amountCents: 100,
        requestId: 'third',
      }),
    );
    await c.run('payment', {
      expenseId: direct.id,
      payerId: 'camila',
      amountCents: 100,
      requestId: 'directpay',
    });
  });
  await t.test('retoma divisão interrompida sem duplicar a despesa', async () => {
    const interrupted = client('ana', 3);
    await assert.rejects(
      interrupted.run('createExpense', {
        houseId: h.id,
        title: 'Retomada',
        totalCents: 2000,
        dateKey: '2026-09-11',
        recipientId: null,
        splits: [
          { memberId: 'ana', amountCents: 500 },
          { memberId: 'bruno', amountCents: 1500 },
        ],
        requestId: 'resume1',
      }),
      /Interrupção/,
    );
    const expenses = await a.run('listExpenses', { houseId: h.id, competence: '2026-09' });
    const resumed = expenses.filter((e) => e.title === 'Retomada');
    assert.equal(resumed.length, 1);
    assert.equal(resumed[0].editing, false);
    assert.equal(resumed[0].allocationTotalCents, 2000);
  });
  await t.test(
    'exclusão lógica preserva pagamentos e perfil só permite dados próprios',
    async () => {
      await a.run('deleteExpense', {
        expenseId: e.id,
        expectedVersion: e.version,
        requestId: 'delete1',
      });
      assert.equal((await getDoc(doc(a.db, 'expenses', e.id))).data().deleted, true);
      await assert.rejects(
        b.run('payment', {
          expenseId: e.id,
          payerId: 'bruno',
          amountCents: 10,
          requestId: 'afterdelete',
        }),
      );
      await a.run('saveProfile', { displayName: 'Ana', phone: '11999999999' });
      await assertFails(updateDoc(doc(b.db, 'users', 'ana'), { displayName: 'Falso' }));
    },
  );
});
test('Casa: contador de moradores, saída, votação e regras de tarefas e compras', async (t) => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const uid of ['lia', 'leo', 'lu'])
      await setDoc(doc(ctx.firestore(), 'users', uid), {
        uid,
        email: uid + '@example.test',
        displayName: uid,
        phone: null,
        createdAt: serverTimestamp(),
      });
  });
  const lia = client('lia'),
    leo = client('leo'),
    lu = client('lu');
  let houseId;
  await t.test('contador acompanha quem entra', async () => {
    const house = await lia.run('createHouse', { name: 'Casa 2', requestId: 'h2' });
    houseId = house.id;
    assert.equal(house.memberCount, 1);
    await leo.run('joinHouse', { code: house.inviteCode, requestId: 'j' });
    await lu.run('joinHouse', { code: house.inviteCode, requestId: 'j' });
    assert.equal((await lia.run('house', { houseId })).memberCount, 3);
  });
  await t.test('sai da casa com despesas registradas; pendência bloqueia', async () => {
    await lia.run('createExpense', {
      houseId,
      title: 'Luz',
      totalCents: 3000,
      dateKey: '2026-10-05',
      recipientId: 'lia',
      splits: [
        { memberId: 'lia', amountCents: 0 },
        { memberId: 'leo', amountCents: 3000 },
      ],
      requestId: 'luz',
    });
    await assert.rejects(leo.run('leaveHouse', { houseId }), /pendentes a pagar/);
    await lu.run('checkNoPendingFinancials');
    await lu.run('leaveHouse', { houseId });
    assert.equal(await lu.run('myHouse'), null);
    assert.equal((await lia.run('house', { houseId })).memberCount, 2);
    assert.equal((await lia.run('members', { houseId })).length, 2);
  });
  await t.test('tarefa e compra não mudam de casa; só o responsável conclui', async () => {
    await setDoc(doc(lia.db, 'tasks', 't1'), {
      id: 't1',
      houseId,
      createdBy: 'lia',
      title: 'Lixo',
      description: null,
      frequency: 'weekly',
      customIntervalDays: null,
      rotationOrder: ['lia', 'leo'],
      currentRotationIndex: 0,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(lia.db, 'task_occurrences', 'o1'), {
      id: 'o1',
      taskId: 't1',
      houseId,
      assigneeId: 'lia',
      dueDate: Timestamp.fromDate(new Date(Date.now() + 86400000)),
      status: 'pending',
      completedAt: null,
      completedBy: null,
      createdAt: serverTimestamp(),
    });
    const occByLeo = doc(leo.db, 'task_occurrences', 'o1');
    await assertFails(
      updateDoc(occByLeo, { status: 'completed', completedAt: serverTimestamp(), completedBy: 'leo' }),
    );
    await assertFails(updateDoc(occByLeo, { status: 'overdue' }));
    await assertFails(updateDoc(occByLeo, { assigneeId: 'lu' }));
    await assertFails(updateDoc(doc(leo.db, 'tasks', 't1'), { houseId: 'outra' }));
    await updateDoc(doc(lia.db, 'task_occurrences', 'o1'), {
      status: 'completed',
      completedAt: serverTimestamp(),
      completedBy: 'lia',
    });
    // Mesmas gravações da conclusão em transação do app: conclui, cria a próxima e avança.
    const due = new Date(Date.now() + 2 * 86400000);
    await setDoc(doc(lia.db, 'task_occurrences', 'o2'), {
      id: 'o2',
      taskId: 't1',
      houseId,
      assigneeId: 'leo',
      dueDate: Timestamp.fromDate(due),
      status: 'pending',
      completedAt: null,
      completedBy: null,
      createdAt: serverTimestamp(),
    });
    const nextId = `t1_${due.getTime() + 7 * 86400000}`;
    const batch = writeBatch(leo.db);
    batch.update(doc(leo.db, 'task_occurrences', 'o2'), {
      status: 'completed',
      completedAt: serverTimestamp(),
      completedBy: 'leo',
    });
    batch.set(doc(leo.db, 'task_occurrences', nextId), {
      id: nextId,
      taskId: 't1',
      houseId,
      assigneeId: 'lia',
      dueDate: Timestamp.fromDate(new Date(due.getTime() + 7 * 86400000)),
      status: 'pending',
      completedAt: null,
      completedBy: null,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(leo.db, 'tasks', 't1'), {
      currentRotationIndex: 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    // Editar o rodízio passa a pendente de quem saiu dele para a vez atual.
    await updateDoc(doc(lia.db, 'tasks', 't1'), {
      rotationOrder: ['leo'],
      currentRotationIndex: 0,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(lia.db, 'task_occurrences', nextId), { assigneeId: 'leo' });
    await setDoc(doc(leo.db, 'shopping_items', 's1'), {
      id: 's1',
      houseId,
      name: 'Arroz',
      quantity: 1,
      notes: null,
      status: 'pending',
      addedBy: 'leo',
      addedAt: serverTimestamp(),
      lastChangedBy: 'leo',
      lastChangedAt: serverTimestamp(),
      boughtAt: null,
      lastBoughtAt: null,
      lastBoughtBy: null,
      purchaseHistory: [],
      version: 1,
    });
    await assertFails(
      updateDoc(doc(lia.db, 'shopping_items', 's1'), { houseId: 'outra', lastChangedBy: 'lia' }),
    );
    await updateDoc(doc(lia.db, 'shopping_items', 's1'), { status: 'in_cart', lastChangedBy: 'lia' });
  });
  await t.test('excluir a casa exige o voto de todos', async () => {
    const houseByLeo = doc(leo.db, 'houses', houseId);
    await assertFails(deleteDoc(houseByLeo));
    await assertFails(updateDoc(houseByLeo, { deleteApprovals: ['lia', 'leo'] }));
    assert.equal((await leo.run('voteDeleteHouse', { houseId })).deleted, false);
    await assertFails(deleteDoc(houseByLeo));
    assert.equal((await lia.run('voteDeleteHouse', { houseId })).deleted, true);
    assert.equal(await leo.run('myHouse'), null);
    assert.equal(await lia.run('myHouse'), null);
  });
});
