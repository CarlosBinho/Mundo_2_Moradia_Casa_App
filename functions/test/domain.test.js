const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateExpense, paymentPending, cents, dateKey } = require('../domain');
const base = () => ({
  title: 'Supermercado',
  totalCents: 18000,
  dateKey: '2026-09-24',
  recipientId: 'A',
  splits: [
    { memberId: 'A', amountCents: 0 },
    { memberId: 'B', amountCents: 5000 },
    { memberId: 'C', amountCents: 7000 },
  ],
});
test('divisão desigual e diferença coberta', () =>
  assert.equal(validateExpense(base(), ['A', 'B', 'C']), 12000));
test('pagamento parcial preserva pendência', () =>
  assert.equal(
    paymentPending(
      { recipientId: 'A' },
      { memberId: 'B', amountCents: 5000, paidCents: 0 },
      'A',
      2000,
    ),
    3000,
  ));
test('somente pagador ou recebedor registra', () =>
  assert.throws(() =>
    paymentPending({ recipientId: 'A' }, { memberId: 'B', amountCents: 5000 }, 'C', 2000),
  ));
test('pagamento direto não permite terceiro confirmar', () => {
  assert.equal(
    paymentPending({ recipientId: null }, { memberId: 'B', amountCents: 5000 }, 'B', 5000),
    0,
  );
  assert.throws(() =>
    paymentPending({ recipientId: null }, { memberId: 'B', amountCents: 5000 }, 'A', 1),
  );
});
test('não permite exceder pendência', () =>
  assert.throws(() =>
    paymentPending(
      { recipientId: 'A' },
      { memberId: 'B', amountCents: 5000, paidCents: 2000 },
      'B',
      3001,
    ),
  ));
test('despesa excluída não recebe pagamento', () =>
  assert.throws(() =>
    paymentPending(
      { deleted: true, recipientId: 'A' },
      { memberId: 'B', amountCents: 5000 },
      'B',
      1,
    ),
  ));
for (const bad of [NaN, Infinity, -1, 1.5, Number.MAX_SAFE_INTEGER])
  test('rejeita valor inválido ' + bad, () => assert.throws(() => cents(bad)));
test('data inválida e ano bissexto', () => {
  assert.throws(() => dateKey('2026-02-29'));
  assert.equal(dateKey('2028-02-29'), '2028-02-29');
});
test('participante repetido', () => {
  const x = base();
  x.splits.push(x.splits[0]);
  assert.throws(() => validateExpense(x, ['A', 'B', 'C']));
});
test('participante de outra casa', () => assert.throws(() => validateExpense(base(), ['A', 'B'])));
test('recebedor não deve a si', () => {
  const x = base();
  x.splits[0].amountCents = 1;
  assert.throws(() => validateExpense(x, ['A', 'B', 'C']));
});
test('divisão não ultrapassa total', () => {
  const x = base();
  x.totalCents = 10000;
  assert.throws(() => validateExpense(x, ['A', 'B', 'C']));
});
test('todos com zero permitido', () => {
  const x = base();
  x.splits.forEach((s) => (s.amountCents = 0));
  assert.equal(validateExpense(x, ['A', 'B', 'C']), 0);
});
