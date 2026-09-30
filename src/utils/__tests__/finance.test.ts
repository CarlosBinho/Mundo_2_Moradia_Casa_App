import { calculateEqualSplit, validateSplits } from '../splitCalculator';
import { moneyInput, inputDate } from '../input';
describe('divisão aprovada', () => {
  test('recebedor tem sua parcela coberta, sem repassar aos colegas', () => {
    expect(calculateEqualSplit(18000, ['A', 'B', 'C'], 'A').map((s) => s.amountCents)).toEqual([
      0, 6000, 6000,
    ]);
  });
  test('centavo restante determinístico', () =>
    expect(calculateEqualSplit(10000, ['A', 'B', 'C'], null).map((s) => s.amountCents)).toEqual([
      3334, 3333, 3333,
    ]));
  test('centavo do recebedor já coberto', () =>
    expect(calculateEqualSplit(10000, ['A', 'B', 'C'], 'A').map((s) => s.amountCents)).toEqual([
      0, 3333, 3333,
    ]));
  test.each([NaN, Infinity, -1, 0, 1.3])('rejeita total %s', (n) =>
    expect(() => calculateEqualSplit(n, ['A'], null)).toThrow(),
  );
  test('rejeita duplicados', () =>
    expect(() => calculateEqualSplit(100, ['A', 'A'], null)).toThrow());
  test('rejeita fração de centavo', () =>
    expect(validateSplits([{ expenseId: 'e', memberId: 'A', amountCents: 0.5 }], 100).valid).toBe(
      false,
    ));
  test('soma menor que total permitida', () =>
    expect(validateSplits([{ expenseId: 'e', memberId: 'A', amountCents: 50 }], 100).valid).toBe(
      true,
    ));
  test.each([
    ['180', 18000],
    ['180,00', 18000],
    ['1.234,56', 123456],
    ['0,01', 1],
    ['0', 0],
  ])('entrada monetária %s', (input, expected) =>
    expect(moneyInput(input as string)).toBe(expected),
  );
  test.each(['-1', '1,999', 'abc', '1.2', ''])(
    'não transforma entrada inválida em dinheiro: %s',
    (input) => expect(() => moneyInput(input)).toThrow(),
  );
  test('data impossível rejeitada', () => expect(() => inputDate('31/02/2026')).toThrow());
  test('preserva dia e mês', () => {
    const d = inputDate('31/08/2026');
    expect([d.getDate(), d.getMonth(), d.getFullYear()]).toEqual([31, 7, 2026]);
  });
});
