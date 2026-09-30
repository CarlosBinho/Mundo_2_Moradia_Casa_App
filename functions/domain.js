'use strict';
function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}
function cents(n, positive = false) {
  requireValue(
    Number.isSafeInteger(n) && n >= (positive ? 1 : 0) && n <= 100000000000,
    'Informe um valor válido em centavos inteiros.',
  );
  return n;
}
function dateKey(value) {
  requireValue(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'Data inválida.');
  const date = new Date(value + 'T12:00:00Z');
  requireValue(
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value,
    'Data inválida.',
  );
  return value;
}
function validateExpense(data, memberIds) {
  requireValue(
    typeof data.title === 'string' &&
      data.title.trim().length > 0 &&
      data.title.trim().length <= 100,
    'Título obrigatório, até 100 caracteres.',
  );
  cents(data.totalCents, true);
  dateKey(data.dateKey);
  requireValue(
    data.recipientId === null || memberIds.includes(data.recipientId),
    'Recebedor não pertence à casa.',
  );
  requireValue(
    Array.isArray(data.splits) && data.splits.length > 0 && data.splits.length <= memberIds.length,
    'Selecione participantes.',
  );
  const seen = new Set();
  let sum = 0;
  for (const split of data.splits) {
    requireValue(
      split && memberIds.includes(split.memberId) && !seen.has(split.memberId),
      'Participante inválido ou repetido.',
    );
    seen.add(split.memberId);
    sum += cents(split.amountCents);
    requireValue(
      split.memberId !== data.recipientId || split.amountCents === 0,
      'Recebedor não paga a si próprio.',
    );
  }
  requireValue(sum <= data.totalCents, 'A divisão ultrapassa o total.');
  return sum;
}
function paymentPending(expense, split, uid, amount) {
  requireValue(!expense.deleted, 'Despesa excluída.');
  requireValue(
    uid === split.memberId || uid === expense.recipientId,
    'Apenas pagador ou recebedor pode registrar.',
  );
  cents(amount, true);
  const pending = split.amountCents - (split.paidCents || 0);
  requireValue(amount <= pending, 'Pagamento maior que a pendência.');
  return pending - amount;
}
module.exports = { requireValue, cents, dateKey, validateExpense, paymentPending };
