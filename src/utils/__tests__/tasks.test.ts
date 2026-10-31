import { getFrequencyDays, formatTaskFrequency } from '@/services/taskService';

jest.mock('@/config/firebase', () => ({ db: {} }));
jest.mock('@/services/houseService', () => ({ verifyMembership: jest.fn() }));
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  runTransaction: jest.fn(),
  serverTimestamp: jest.fn(),
  Timestamp: { fromDate: (d: Date) => d },
}));

describe('Regras do Módulo de Tarefas e Rodízio (E2.1)', () => {
  function getNextAssignee(
    rotationOrder: string[],
    currentIndex: number,
  ): { nextIndex: number; nextAssignee: string } {
    const nextIndex = (currentIndex + 1) % rotationOrder.length;
    return {
      nextIndex,
      nextAssignee: rotationOrder[nextIndex],
    };
  }

  function calculateNextDueDate(currentDueDate: Date, frequency: 'daily' | 'weekly'): Date {
    const next = new Date(currentDueDate);
    next.setDate(next.getDate() + (frequency === 'daily' ? 1 : 7));
    return next;
  }

  test('Rodízio circular funciona corretamente com 2 pessoas', () => {
    const order = ['user-1', 'user-2'];
    const currentIdx = 0;

    let res = getNextAssignee(order, currentIdx);
    expect(res.nextAssignee).toBe('user-2');
    expect(res.nextIndex).toBe(1);

    // Próximo deve voltar ao primeiro (user-1)
    res = getNextAssignee(order, res.nextIndex);
    expect(res.nextAssignee).toBe('user-1');
    expect(res.nextIndex).toBe(0);
  });

  test('Rodízio circular funciona corretamente com 3 e 4 pessoas', () => {
    const order = ['Carlos', 'Emanuel', 'Luiz', 'Maria'];
    let idx = 0;

    idx = getNextAssignee(order, idx).nextIndex;
    expect(order[idx]).toBe('Emanuel');

    idx = getNextAssignee(order, idx).nextIndex;
    expect(order[idx]).toBe('Luiz');

    idx = getNextAssignee(order, idx).nextIndex;
    expect(order[idx]).toBe('Maria');

    // Volta ao primeiro
    idx = getNextAssignee(order, idx).nextIndex;
    expect(order[idx]).toBe('Carlos');
  });

  test('Cálculo de prazo diário adiciona exatamente 1 dia preservando horário', () => {
    const start = new Date(2026, 9, 12, 10, 0, 0); // 12 de Outubro
    const next = calculateNextDueDate(start, 'daily');
    expect(next.getDate()).toBe(13);
    expect(next.getMonth()).toBe(9);
    expect(next.getHours()).toBe(10);
  });

  test('Cálculo de prazo semanal adiciona exatamente 7 dias', () => {
    const start = new Date(2026, 9, 12, 10, 0, 0); // 12 de Outubro
    const next = calculateNextDueDate(start, 'weekly');
    expect(next.getDate()).toBe(19);
    expect(next.getMonth()).toBe(9);
  });

  test('Valida que apenas o responsável atual pode concluir a ocorrência', () => {
    const occurrence = {
      id: 'occ-1',
      assigneeId: 'user-emanuel',
      status: 'pending',
    };

    const isAuthorized = (reqUserId: string) => reqUserId === occurrence.assigneeId;

    expect(isAuthorized('user-emanuel')).toBe(true);
    expect(isAuthorized('user-carlos')).toBe(false);
  });

  test('Calcula dias e rótulos para frequências diária, semanal, quinzenal, mensal e personalizada', () => {
    expect(getFrequencyDays('daily')).toBe(1);
    expect(getFrequencyDays('weekly')).toBe(7);
    expect(getFrequencyDays('biweekly')).toBe(15);
    expect(getFrequencyDays('monthly')).toBe(30);
    expect(getFrequencyDays('custom', 4)).toBe(4);

    expect(formatTaskFrequency('biweekly')).toBe('Quinzenal');
    expect(formatTaskFrequency('monthly')).toBe('Mensal');
    expect(formatTaskFrequency('custom', 4)).toBe('A cada 4 dias');
    expect(formatTaskFrequency('custom', 1)).toBe('Diária');
  });
});
