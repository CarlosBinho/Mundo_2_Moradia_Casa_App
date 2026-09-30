import { ExpenseSplit } from '../types/expense';
export function calculateEqualSplit(
  totalCents: number,
  ids: string[],
  recipientId: string | null,
  expenseId = '',
): ExpenseSplit[] {
  if (!Number.isSafeInteger(totalCents) || totalCents <= 0) throw new Error('Total inválido.');
  if (!ids.length || new Set(ids).size !== ids.length || ids.some((id) => !id))
    throw new Error('Participantes inválidos.');
  const base = Math.floor(totalCents / ids.length),
    rest = totalCents % ids.length;
  return ids.map((memberId, index) => ({
    expenseId,
    memberId,
    amountCents: memberId === recipientId ? 0 : base + (index < rest ? 1 : 0),
  }));
}
export function validateSplits(
  splits: ExpenseSplit[],
  totalCents: number,
): { valid: boolean; message: string } {
  if (!Number.isSafeInteger(totalCents) || totalCents <= 0)
    return { valid: false, message: 'Total inválido.' };
  if (
    !splits.length ||
    new Set(splits.map((s) => s.memberId)).size !== splits.length ||
    splits.some((s) => !s.memberId)
  )
    return { valid: false, message: 'Participantes inválidos ou repetidos.' };
  if (splits.some((s) => !Number.isSafeInteger(s.amountCents) || s.amountCents < 0))
    return { valid: false, message: 'Informe valores não negativos em centavos inteiros.' };
  if (splits.reduce((a, s) => a + s.amountCents, 0) > totalCents)
    return { valid: false, message: 'A soma ultrapassa o total.' };
  return { valid: true, message: '' };
}
