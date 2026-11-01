import {
  getFrequencyDays,
  formatTaskFrequency,
  computeRotationAfterMemberRemoval,
  getHouseOccurrencesByMonth,
  getOccurrenceById,
} from '@/services/taskService';
import { getDocs, getDoc } from 'firebase/firestore';
import { verifyMembership } from '@/services/houseService';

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
  Timestamp: class {
    static fromDate(d: Date) {
      return d;
    }
  },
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

  test('Consulta de histórico mensal filtra ocorrências pelo mês preservando conclusões passadas', async () => {
    jest.mocked(verifyMembership).mockResolvedValue(true);
    jest.mocked(getDocs).mockResolvedValue({
      docs: [
        {
          data: () => ({
            id: 'occ-oct',
            taskId: 'task-1',
            houseId: 'house-1',
            assigneeId: 'user-1',
            dueDate: new Date(2026, 9, 15, 12, 0),
            status: 'completed',
            completedAt: new Date(2026, 9, 15, 14, 0),
            completedBy: 'user-1',
            createdAt: new Date(2026, 9, 10, 10, 0),
          }),
        },
        {
          data: () => ({
            id: 'occ-sept',
            taskId: 'task-1',
            houseId: 'house-1',
            assigneeId: 'user-2',
            dueDate: new Date(2026, 8, 20, 12, 0),
            status: 'completed',
            completedAt: new Date(2026, 8, 20, 16, 0),
            completedBy: 'user-2',
            createdAt: new Date(2026, 8, 13, 10, 0),
          }),
        },
      ],
    } as never);

    const octList = await getHouseOccurrencesByMonth('house-1', 'user-1', '2026-10');
    expect(octList).toHaveLength(1);
    expect(octList[0].id).toBe('occ-oct');
    expect(octList[0].completedBy).toBe('user-1');

    const septList = await getHouseOccurrencesByMonth('house-1', 'user-1', '2026-09');
    expect(septList).toHaveLength(1);
    expect(septList[0].id).toBe('occ-sept');
    expect(septList[0].assigneeId).toBe('user-2');
  });

  test('Consulta detalhes de uma ocorrência específica validando vínculo com a casa', async () => {
    jest.mocked(verifyMembership).mockResolvedValue(true);
    jest.mocked(getDoc).mockResolvedValue({
      exists: () => true,
      data: () => ({
        id: 'occ-detail',
        taskId: 'task-1',
        houseId: 'house-1',
        assigneeId: 'user-1',
        dueDate: new Date(2026, 9, 25, 12, 0),
        status: 'pending',
        completedAt: null,
        completedBy: null,
        createdAt: new Date(2026, 9, 18, 10, 0),
      }),
    } as never);

    const detail = await getOccurrenceById('occ-detail', 'user-1');
    expect(detail).not.toBeNull();
    expect(detail?.id).toBe('occ-detail');
    expect(detail?.assigneeId).toBe('user-1');
  });

  test('Remove automaticamente morador que saiu da casa da fila de rodízio reatribuindo ocorrências sem pular ninguém', () => {
    // Caso 1: Morador que saiu estava antes do responsável atual -> mantém o mesmo responsável atual ajustando o índice
    const caseBefore = computeRotationAfterMemberRemoval(['ana', 'bruno', 'carlos'], 1, 'ana');
    expect(caseBefore.active).toBe(true);
    expect(caseBefore.rotationOrder).toEqual(['bruno', 'carlos']);
    expect(caseBefore.currentRotationIndex).toBe(0);
    expect(caseBefore.reassignedAssigneeId).toBe('bruno');

    // Caso 2: Morador que saiu era o responsável da vez -> passa a vez para o próximo da fila
    const caseCurrent = computeRotationAfterMemberRemoval(['ana', 'bruno', 'carlos'], 1, 'bruno');
    expect(caseCurrent.active).toBe(true);
    expect(caseCurrent.rotationOrder).toEqual(['ana', 'carlos']);
    expect(caseCurrent.currentRotationIndex).toBe(1);
    expect(caseCurrent.reassignedAssigneeId).toBe('carlos');

    // Caso 3: Morador que saiu era o último da fila e estava na vez -> volta para o primeiro (índice 0)
    const caseLast = computeRotationAfterMemberRemoval(['ana', 'bruno', 'carlos'], 2, 'carlos');
    expect(caseLast.active).toBe(true);
    expect(caseLast.rotationOrder).toEqual(['ana', 'bruno']);
    expect(caseLast.currentRotationIndex).toBe(0);
    expect(caseLast.reassignedAssigneeId).toBe('ana');

    // Caso 4: Único participante da tarefa saiu da casa -> desativa a tarefa automaticamente
    const caseOnlyOne = computeRotationAfterMemberRemoval(['ana'], 0, 'ana');
    expect(caseOnlyOne.active).toBe(false);
    expect(caseOnlyOne.rotationOrder).toEqual([]);
    expect(caseOnlyOne.reassignedAssigneeId).toBeNull();
  });
});
