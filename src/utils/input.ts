export function moneyInput(value: string): number {
  const s = value.trim().replace(/^R\$\s*/, '');
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s))
    throw new Error('Use reais no formato 180,00.');
  const [whole, fraction = ''] = s.replace(/\./g, '').split(',');
  const n = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(n) || n > 100000000000) throw new Error('Valor fora do limite.');
  return n;
}
export const moneyText = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
export function inputDate(value: string): Date {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!m) throw new Error('Use data DD/MM/AAAA.');
  const d = new Date(+m[3], +m[2] - 1, +m[1], 12);
  if (d.getDate() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getFullYear() !== +m[3])
    throw new Error('Data inválida.');
  return d;
}
