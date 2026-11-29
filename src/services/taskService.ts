import {
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc,
  query,
  where,
  runTransaction,
  serverTimestamp,
  Timestamp,
  UpdateData,
  DocumentData,
} from 'firebase/firestore';
import { db } from '@/config/firebase';
import { Task, TaskOccurrence, TaskFrequency, OccurrenceStatus } from '@/types/task';
import { verifyMembership } from '@/services/houseService';
import { MAX_TASK_TITLE_LENGTH, MAX_TASK_DESCRIPTION_LENGTH } from '@/config/constants';

const TASKS_COLLECTION = 'tasks';
const OCCURRENCES_COLLECTION = 'task_occurrences';

// --- Interfaces de parâmetros ---

export interface CreateTaskParams {
  houseId: string;
  userId: string;
  title: string;
  description?: string;
  frequency: TaskFrequency;
  customIntervalDays?: number | null;
  /** IDs dos participantes na ordem do rodízio */
  rotationOrder: string[];
}

export interface UpdateTaskParams {
  taskId: string;
  userId: string;
  title?: string;
  description?: string | null;
  frequency?: TaskFrequency;
  customIntervalDays?: number | null;
  rotationOrder?: string[];
}

export const getFrequencyDays = (
  frequency: TaskFrequency,
  customIntervalDays?: number | null,
): number => {
  switch (frequency) {
    case 'daily':
      return 1;
    case 'weekly':
      return 7;
    case 'biweekly':
      return 15;
    case 'monthly':
      return 30;
    case 'custom':
      return customIntervalDays && customIntervalDays >= 1 ? Math.floor(customIntervalDays) : 7;
    default:
      return 7;
  }
};

export const formatTaskFrequency = (
  frequency: TaskFrequency,
  customIntervalDays?: number | null,
): string => {
  switch (frequency) {
    case 'daily':
      return 'Diária';
    case 'weekly':
      return 'Semanal';
    case 'biweekly':
      return 'Quinzenal';
    case 'monthly':
      return 'Mensal';
    case 'custom': {
      const days =
        customIntervalDays && customIntervalDays >= 1 ? Math.floor(customIntervalDays) : 7;
      return days === 1 ? 'Diária' : `A cada ${days} dias`;
    }
    default:
      return 'Semanal';
  }
};

export interface RotationRemovalResult {
  rotationOrder: string[];
  currentRotationIndex: number;
  active: boolean;
  reassignedAssigneeId: string | null;
}

/**
 * Calcula a nova fila de rodízio, o novo índice atual e o novo responsável
 * quando um morador sai da casa, sem pular nenhum participante.
 */
export const computeRotationAfterMemberRemoval = (
  rotationOrder: string[],
  currentRotationIndex: number,
  removedUserId: string,
): RotationRemovalResult => {
  const safeCurrentIdx =
    rotationOrder.length > 0
      ? Math.max(0, Math.min(currentRotationIndex, rotationOrder.length - 1))
      : 0;
  const removedIdx = rotationOrder.indexOf(removedUserId);

  if (removedIdx === -1) {
    return {
      rotationOrder,
      currentRotationIndex: safeCurrentIdx,
      active: rotationOrder.length > 0,
      reassignedAssigneeId: rotationOrder.length > 0 ? rotationOrder[safeCurrentIdx] : null,
    };
  }

  const nextRotation = rotationOrder.filter((id) => id !== removedUserId);
  if (nextRotation.length === 0) {
    return {
      rotationOrder: [],
      currentRotationIndex: 0,
      active: false,
      reassignedAssigneeId: null,
    };
  }

  let nextIdx: number;
  if (removedIdx < safeCurrentIdx) {
    nextIdx = safeCurrentIdx - 1;
  } else if (removedIdx === safeCurrentIdx) {
    nextIdx = removedIdx % nextRotation.length;
  } else {
    nextIdx = safeCurrentIdx;
  }

  return {
    rotationOrder: nextRotation,
    currentRotationIndex: nextIdx,
    active: true,
    reassignedAssigneeId: nextRotation[nextIdx],
  };
};

// --- Funções auxiliares ---

/** Converte Timestamp do Firestore para Date */
const toDate = (ts: unknown): Date => {
  if (!ts) return new Date();
  if (ts instanceof Timestamp) return ts.toDate();
  if (ts instanceof Date) return ts;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    return (ts as { toDate: () => Date }).toDate();
  }
  return new Date(ts as string | number);
};

/** Adiciona dias a uma data */
const addDays = (date: Date, days: number): Date => {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
};

/**
 * Verifica se todos os userIds pertencem à casa usando a coleção memberships.
 * Reutiliza o verifyMembership do houseService.
 */
const verifyAllMembersOfHouse = async (houseId: string, userIds: string[]): Promise<boolean> => {
  const checks = await Promise.all(userIds.map((uid) => verifyMembership(uid, houseId)));
  return checks.every(Boolean);
};

/** Converte documento Firestore em TaskOccurrence tipado */
const docToOccurrence = (data: Record<string, unknown>): TaskOccurrence => ({
  id: data.id as string,
  taskId: data.taskId as string,
  houseId: data.houseId as string,
  assigneeId: data.assigneeId as string,
  dueDate: toDate(data.dueDate),
  status: data.status as OccurrenceStatus,
  completedAt: data.completedAt ? toDate(data.completedAt) : null,
  completedBy: (data.completedBy as string) || null,
  createdAt: toDate(data.createdAt),
});

/** Converte documento Firestore em Task tipado */
const docToTask = (data: Record<string, unknown>): Task => ({
  id: data.id as string,
  houseId: data.houseId as string,
  title: data.title as string,
  description: (data.description as string) || null,
  frequency: data.frequency as TaskFrequency,
  customIntervalDays: typeof data.customIntervalDays === 'number' ? data.customIntervalDays : null,
  rotationOrder: data.rotationOrder as string[],
  currentRotationIndex: data.currentRotationIndex as number,
  active: data.active as boolean,
  createdBy: (data.createdBy || data.creatorId) as string,
  createdAt: toDate(data.createdAt),
  updatedAt: toDate(data.updatedAt),
});

// ============================
// 1. Criar tarefa
// ============================
export const createTask = async (params: CreateTaskParams): Promise<Task> => {
  const { houseId, userId, title, description, frequency, customIntervalDays, rotationOrder } =
    params;

  // Validações
  if (!title || title.trim() === '') {
    throw new Error('Título da tarefa é obrigatório');
  }
  if (title.length > MAX_TASK_TITLE_LENGTH) {
    throw new Error(`Título deve ter no máximo ${MAX_TASK_TITLE_LENGTH} caracteres`);
  }
  if (description && description.length > MAX_TASK_DESCRIPTION_LENGTH) {
    throw new Error(`Descrição deve ter no máximo ${MAX_TASK_DESCRIPTION_LENGTH} caracteres`);
  }
  if (!rotationOrder || rotationOrder.length === 0) {
    throw new Error('É necessário pelo menos um participante');
  }
  if (
    frequency === 'custom' &&
    (!customIntervalDays ||
      !Number.isInteger(customIntervalDays) ||
      customIntervalDays < 1 ||
      customIntervalDays > 365)
  ) {
    throw new Error('Informe um intervalo válido entre 1 e 365 dias');
  }

  // Verificar que o criador e todos os participantes pertencem à casa
  const allUsers = Array.from(new Set([userId, ...rotationOrder]));
  const allBelong = await verifyAllMembersOfHouse(houseId, allUsers);
  if (!allBelong) {
    throw new Error('Todos os participantes devem pertencer à casa');
  }

  let createdTask: Task | null = null;

  await runTransaction(db, async (transaction) => {
    const taskRef = doc(collection(db, TASKS_COLLECTION));
    const now = new Date();

    const taskData = {
      id: taskRef.id,
      houseId,
      createdBy: userId,
      title: title.trim(),
      description: description?.trim() || null,
      frequency,
      customIntervalDays: frequency === 'custom' ? customIntervalDays! : null,
      rotationOrder,
      currentRotationIndex: 0,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    transaction.set(taskRef, taskData);

    // Gerar primeira ocorrência automaticamente
    const firstOccurrenceRef = doc(collection(db, OCCURRENCES_COLLECTION));
    const dueDate = addDays(now, getFrequencyDays(frequency, customIntervalDays));

    const occurrenceData = {
      id: firstOccurrenceRef.id,
      taskId: taskRef.id,
      houseId,
      assigneeId: rotationOrder[0],
      dueDate: Timestamp.fromDate(dueDate),
      status: 'pending' as OccurrenceStatus,
      completedAt: null,
      completedBy: null,
      createdAt: serverTimestamp(),
    };

    transaction.set(firstOccurrenceRef, occurrenceData);

    createdTask = {
      ...taskData,
      description: taskData.description,
      createdAt: now,
      updatedAt: now,
    } as Task;
  });

  return createdTask!;
};

// ============================
// 2. Consultar tarefa
// ============================
export const getTask = async (taskId: string, requestingUserId: string): Promise<Task | null> => {
  const taskRef = doc(db, TASKS_COLLECTION, taskId);
  const taskSnap = await getDoc(taskRef);

  if (!taskSnap.exists()) return null;
  const data = taskSnap.data();

  const belongs = await verifyMembership(requestingUserId, data.houseId as string);
  if (!belongs) {
    throw new Error('Você não tem permissão para acessar esta tarefa');
  }

  return docToTask(data);
};

// ============================
// 3. Listar tarefas da casa
// ============================
export const getHouseTasks = async (
  houseId: string,
  requestingUserId: string,
  options?: { includeInactive?: boolean },
): Promise<Task[]> => {
  const belongs = await verifyMembership(requestingUserId, houseId);
  if (!belongs) {
    throw new Error('Você não tem permissão para acessar esta tarefa');
  }

  const tasksQuery = query(collection(db, TASKS_COLLECTION), where('houseId', '==', houseId));

  const snapshot = await getDocs(tasksQuery);
  return snapshot.docs
    .map((d) => docToTask(d.data()))
    .filter((t) => (options?.includeInactive ? true : t.active))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
};

// ============================
// 4. Editar tarefa
// ============================
export const updateTask = async (params: UpdateTaskParams): Promise<Task> => {
  const { taskId, userId, title, description, frequency, customIntervalDays, rotationOrder } =
    params;

  const taskRef = doc(db, TASKS_COLLECTION, taskId);
  const taskSnap = await getDoc(taskRef);
  if (!taskSnap.exists()) {
    throw new Error('Tarefa não encontrada');
  }

  const taskData = taskSnap.data();
  const belongs = await verifyMembership(userId, taskData.houseId as string);
  if (!belongs) {
    throw new Error('Você não tem permissão para acessar esta tarefa');
  }

  // Validar campos
  if (title !== undefined) {
    if (title.trim() === '') throw new Error('Título da tarefa é obrigatório');
    if (title.length > MAX_TASK_TITLE_LENGTH) {
      throw new Error(`Título deve ter no máximo ${MAX_TASK_TITLE_LENGTH} caracteres`);
    }
  }
  if (
    description !== undefined &&
    description !== null &&
    description.length > MAX_TASK_DESCRIPTION_LENGTH
  ) {
    throw new Error(`Descrição deve ter no máximo ${MAX_TASK_DESCRIPTION_LENGTH} caracteres`);
  }

  // Montar atualizações (afetam apenas ocorrências futuras)
  const updates: UpdateData<DocumentData> = { updatedAt: serverTimestamp() };
  if (title !== undefined) updates.title = title.trim();
  if (description !== undefined) updates.description = description;
  if (frequency !== undefined) {
    if (
      frequency === 'custom' &&
      (!customIntervalDays ||
        !Number.isInteger(customIntervalDays) ||
        customIntervalDays < 1 ||
        customIntervalDays > 365)
    ) {
      throw new Error('Informe um intervalo válido entre 1 e 365 dias');
    }
    updates.frequency = frequency;
    updates.customIntervalDays = frequency === 'custom' ? customIntervalDays! : null;
  } else if (customIntervalDays !== undefined) {
    updates.customIntervalDays = customIntervalDays;
  }

  if (rotationOrder !== undefined) {
    if (rotationOrder.length === 0) {
      throw new Error('É necessário pelo menos um participante');
    }
    const allBelong = await verifyAllMembersOfHouse(taskData.houseId as string, rotationOrder);
    if (!allBelong) {
      throw new Error('Todos os participantes devem pertencer à casa');
    }
    updates.rotationOrder = rotationOrder;
    // Ajustar índice se necessário (não ultrapassar o novo tamanho)
    const currentIdx = (taskData.currentRotationIndex as number) || 0;
    updates.currentRotationIndex = Math.min(currentIdx, rotationOrder.length - 1);
  }

  await updateDoc(taskRef, updates);

  // Quem saiu do rodízio não fica preso a uma tarefa pendente: ela passa para a vez atual.
  if (rotationOrder !== undefined) {
    const nextAssignee = rotationOrder[updates.currentRotationIndex as number];
    const pending = await getDocs(
      query(collection(db, OCCURRENCES_COLLECTION), where('taskId', '==', taskId)),
    );
    for (const occ of pending.docs) {
      const o = occ.data();
      if (
        (o.status === 'pending' || o.status === 'overdue') &&
        !rotationOrder.includes(o.assigneeId as string)
      ) {
        await updateDoc(occ.ref, { assigneeId: nextAssignee });
      }
    }
  }

  const updatedSnap = await getDoc(taskRef);
  return docToTask(updatedSnap.data()!);
};

// ============================
// 5. Desativar tarefa
// ============================
export const deactivateTask = async (taskId: string, userId: string): Promise<void> => {
  const taskRef = doc(db, TASKS_COLLECTION, taskId);
  const taskSnap = await getDoc(taskRef);
  if (!taskSnap.exists()) {
    throw new Error('Tarefa não encontrada');
  }

  const data = taskSnap.data();
  const belongs = await verifyMembership(userId, data.houseId as string);
  if (!belongs) {
    throw new Error('Você não tem permissão para acessar esta tarefa');
  }

  await updateDoc(taskRef, {
    active: false,
    updatedAt: serverTimestamp(),
  });
};

// ============================
// 6. Listar ocorrências de uma tarefa
// ============================
export const getTaskOccurrences = async (
  taskId: string,
  requestingUserId: string,
  options?: { month?: string },
): Promise<TaskOccurrence[]> => {
  const taskRef = doc(db, TASKS_COLLECTION, taskId);
  const taskSnap = await getDoc(taskRef);
  if (!taskSnap.exists()) {
    throw new Error('Tarefa não encontrada');
  }

  const data = taskSnap.data();
  const belongs = await verifyMembership(requestingUserId, data.houseId as string);
  if (!belongs) {
    throw new Error('Você não tem permissão para acessar esta tarefa');
  }

  const occQuery = query(collection(db, OCCURRENCES_COLLECTION), where('taskId', '==', taskId));

  const snapshot = await getDocs(occQuery);
  let occurrences = snapshot.docs
    .map((d) => docToOccurrence(d.data()))
    .sort((a, b) => b.dueDate.getTime() - a.dueDate.getTime());

  // Filtrar por mês se solicitado
  if (options?.month) {
    const [yearStr, monthStr] = options.month.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    occurrences = occurrences.filter((occ) => {
      const d = occ.dueDate;
      return d.getFullYear() === year && d.getMonth() + 1 === month;
    });
  }

  return occurrences;
};

// ============================
// 7. Ocorrências pendentes/atrasadas da casa
// ============================
export const getCurrentOccurrences = async (
  houseId: string,
  requestingUserId: string,
): Promise<TaskOccurrence[]> => {
  const belongs = await verifyMembership(requestingUserId, houseId);
  if (!belongs) {
    throw new Error('Você não tem permissão para acessar esta tarefa');
  }

  const [occSnapshot, tasksSnapshot] = await Promise.all([
    getDocs(query(collection(db, OCCURRENCES_COLLECTION), where('houseId', '==', houseId))),
    getDocs(query(collection(db, TASKS_COLLECTION), where('houseId', '==', houseId))),
  ]);

  const activeTaskIds = new Set(
    tasksSnapshot.docs
      .map((d) => d.data())
      .filter((t) => t.active !== false)
      .map((t) => t.id as string),
  );

  return occSnapshot.docs
    .map((d) => docToOccurrence(d.data()))
    .filter(
      (occ) =>
        activeTaskIds.has(occ.taskId) && (occ.status === 'pending' || occ.status === 'overdue'),
    )
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
};

// ============================
// 8. Minhas ocorrências pendentes
// ============================
export const getMyOccurrences = async (
  houseId: string,
  userId: string,
): Promise<TaskOccurrence[]> => {
  const belongs = await verifyMembership(userId, houseId);
  if (!belongs) {
    throw new Error('Você não tem permissão para acessar esta tarefa');
  }

  const occQuery = query(
    collection(db, OCCURRENCES_COLLECTION),
    where('houseId', '==', houseId),
    where('assigneeId', '==', userId),
  );

  const snapshot = await getDocs(occQuery);
  return snapshot.docs
    .map((d) => docToOccurrence(d.data()))
    .filter((occ) => occ.status === 'pending' || occ.status === 'overdue')
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
};

// ============================
// 8b. Consultar ocorrências da casa por mês (atuais e históricas)
// ============================
export const getHouseOccurrencesByMonth = async (
  houseId: string,
  requestingUserId: string,
  month: string,
): Promise<TaskOccurrence[]> => {
  const belongs = await verifyMembership(requestingUserId, houseId);
  if (!belongs) {
    throw new Error('Você não tem permissão para acessar esta tarefa');
  }

  const occQuery = query(collection(db, OCCURRENCES_COLLECTION), where('houseId', '==', houseId));
  const snapshot = await getDocs(occQuery);
  let occurrences = snapshot.docs.map((d) => docToOccurrence(d.data()));

  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [yearStr, monthStr] = month.split('-');
    const year = parseInt(yearStr, 10);
    const monthNum = parseInt(monthStr, 10);
    occurrences = occurrences.filter((occ) => {
      const dueMatch =
        occ.dueDate.getFullYear() === year && occ.dueDate.getMonth() + 1 === monthNum;
      const completedMatch =
        !!occ.completedAt &&
        occ.completedAt.getFullYear() === year &&
        occ.completedAt.getMonth() + 1 === monthNum;
      return dueMatch || completedMatch;
    });
  }

  return occurrences.sort((a, b) => b.dueDate.getTime() - a.dueDate.getTime());
};

// ============================
// 8c. Consultar detalhes de uma ocorrência específica
// ============================
export const getOccurrenceById = async (
  occurrenceId: string,
  requestingUserId: string,
): Promise<TaskOccurrence | null> => {
  const occRef = doc(db, OCCURRENCES_COLLECTION, occurrenceId);
  const occSnap = await getDoc(occRef);
  if (!occSnap.exists()) return null;

  const data = occSnap.data();
  const belongs = await verifyMembership(requestingUserId, data.houseId as string);
  if (!belongs) {
    throw new Error('Você não tem permissão para acessar esta ocorrência');
  }

  return docToOccurrence(data);
};

// ============================
// 9. Concluir ocorrência
// ============================
export const completeOccurrence = async (
  occurrenceId: string,
  userId: string,
): Promise<TaskOccurrence> => {
  const occRef = doc(db, OCCURRENCES_COLLECTION, occurrenceId);
  const occSnap = await getDoc(occRef);
  if (!occSnap.exists()) {
    throw new Error('Ocorrência não encontrada');
  }

  const occData = occSnap.data();

  // Apenas o responsável pode concluir
  if (occData.assigneeId !== userId) {
    throw new Error('Apenas o responsável pode concluir esta ocorrência');
  }

  // Se já concluída, retornar sem erro (idempotente)
  if (occData.status === 'completed') {
    return docToOccurrence(occData);
  }

  const taskRef = doc(db, TASKS_COLLECTION, occData.taskId as string);
  const now = new Date();
  let alreadyDone = false;

  // Concluir, gerar a próxima e avançar o rodízio numa transação só: um toque duplo ou dois
  // aparelhos ao mesmo tempo não criam duas próximas ocorrências nem pulam ninguém.
  await runTransaction(db, async (tx) => {
    const [occTx, taskTx] = await Promise.all([tx.get(occRef), tx.get(taskRef)]);
    if (!occTx.exists()) throw new Error('Ocorrência não encontrada');
    if (!taskTx.exists()) throw new Error('Tarefa não encontrada');
    if (occTx.data().status === 'completed') {
      alreadyDone = true;
      return;
    }
    tx.update(occRef, {
      status: 'completed',
      completedAt: serverTimestamp(),
      completedBy: userId,
    });
    const next = nextOccurrence({ id: taskTx.id, ...taskTx.data() }, toDate(occTx.data().dueDate));
    if (next) {
      tx.set(doc(db, OCCURRENCES_COLLECTION, next.data.id), next.data);
      tx.update(taskRef, { currentRotationIndex: next.index, updatedAt: serverTimestamp() });
    }
  });

  if (alreadyDone) {
    const fresh = await getDoc(occRef);
    return docToOccurrence(fresh.data() ?? occData);
  }
  return {
    ...docToOccurrence(occData),
    status: 'completed',
    completedAt: now,
    completedBy: userId,
  };
};

// ============================
// 10. Próxima ocorrência (interno)
// ============================
const nextOccurrence = (taskData: Record<string, unknown>, currentOccurrenceDueDate: Date) => {
  if (!(taskData.active as boolean)) return null;

  const rotationOrder = (taskData.rotationOrder as string[]) || [];
  if (rotationOrder.length === 0) return null;

  const currentIndex = (taskData.currentRotationIndex as number) || 0;
  const nextIndex = (currentIndex + 1) % rotationOrder.length;
  const frequency = (taskData.frequency as TaskFrequency) || 'weekly';
  const customIntervalDays =
    typeof taskData.customIntervalDays === 'number' ? taskData.customIntervalDays : null;
  const nextDueDate = addDays(
    currentOccurrenceDueDate,
    getFrequencyDays(frequency, customIntervalDays),
  );

  return {
    index: nextIndex,
    data: {
      // Id fixo por tarefa e prazo: nunca há duas "próximas" para a mesma conclusão.
      id: `${taskData.id as string}_${nextDueDate.getTime()}`,
      taskId: taskData.id as string,
      houseId: taskData.houseId as string,
      assigneeId: rotationOrder[nextIndex],
      dueDate: Timestamp.fromDate(nextDueDate),
      status: 'pending' as OccurrenceStatus,
      completedAt: null,
      completedBy: null,
      createdAt: serverTimestamp(),
    },
  };
};

// ============================
// 11. Marcar ocorrências atrasadas
// ============================
export const checkOverdueOccurrences = async (houseId: string): Promise<number> => {
  const now = new Date();

  const occQuery = query(
    collection(db, OCCURRENCES_COLLECTION),
    where('houseId', '==', houseId),
    where('status', '==', 'pending'),
    where('dueDate', '<', Timestamp.fromDate(now)),
  );

  const snapshot = await getDocs(occQuery);
  if (snapshot.empty) return 0;

  let count = 0;
  for (const docSnap of snapshot.docs) {
    await updateDoc(docSnap.ref, { status: 'overdue' });
    count++;
  }

  return count;
};
