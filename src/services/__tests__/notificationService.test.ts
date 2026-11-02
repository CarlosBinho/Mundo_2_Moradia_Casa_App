import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { setDoc, deleteDoc, getDoc } from 'firebase/firestore';
import {
  isValidDeviceToken,
  registerDeviceToken,
  getNotificationPreference,
  setNotificationPreference,
  syncTaskReminders,
  extractOccurrenceTargetFromNotification,
  unlinkDeviceOnLogout,
} from '../notificationService';
import { Task, TaskOccurrence } from '@/types/task';

jest.mock('@/config/firebase', () => ({
  db: {},
}));

jest.mock('firebase/firestore', () => ({
  doc: jest.fn((_, col, id) => ({ col, id })),
  getDoc: jest.fn(),
  setDoc: jest.fn(),
  deleteDoc: jest.fn(),
  serverTimestamp: jest.fn(() => 'mock-timestamp'),
  Timestamp: class {},
}));

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  cancelAllScheduledNotificationsAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  getDevicePushTokenAsync: jest.fn(),
}));

const sampleTask: Task = {
  id: 'task-1',
  houseId: 'house-1',
  title: 'Lavar a louça',
  description: null,
  frequency: 'daily',
  rotationOrder: ['user-a', 'user-b'],
  currentRotationIndex: 0,
  active: true,
  createdBy: 'user-a',
  createdAt: new Date('2026-10-01T10:00:00Z'),
  updatedAt: new Date('2026-10-01T10:00:00Z'),
};

const makeOccurrence = (overrides: Partial<TaskOccurrence> = {}): TaskOccurrence => ({
  id: 'occ-1',
  taskId: 'task-1',
  houseId: 'house-1',
  assigneeId: 'user-a',
  dueDate: new Date('2026-11-05T12:00:00Z'),
  status: 'pending',
  completedAt: null,
  completedBy: null,
  createdAt: new Date('2026-10-31T10:00:00Z'),
  ...overrides,
});

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  jest.mocked(getDoc).mockResolvedValue({ exists: () => false } as never);
  jest.mocked(setDoc).mockResolvedValue(undefined);
  jest.mocked(deleteDoc).mockResolvedValue(undefined);
  let seq = 0;
  jest
    .mocked(Notifications.scheduleNotificationAsync)
    .mockImplementation(async () => `notif-${++seq}`);
  jest.mocked(Notifications.cancelScheduledNotificationAsync).mockResolvedValue(undefined);
  jest.mocked(Notifications.cancelAllScheduledNotificationsAsync).mockResolvedValue(undefined);
});

describe('Notificações de tarefas (E2.5 e E2.6)', () => {
  test('rejeita tokens inválidos e limpa documento no Firestore', async () => {
    expect(isValidDeviceToken('')).toBe(false);
    expect(isValidDeviceToken('curto')).toBe(false);
    expect(isValidDeviceToken('token com espaco')).toBe(false);
    expect(isValidDeviceToken('ExpoPushToken[abc123xyz]')).toBe(true);

    await expect(registerDeviceToken('user-a', '   ', 'android')).rejects.toThrow(
      'Token de notificação inválido',
    );
    expect(deleteDoc).toHaveBeenCalled();
  });

  test('agenda lembrete apenas para o responsável correto e ignora outros moradores', async () => {
    const occUserA = makeOccurrence({ id: 'occ-a', assigneeId: 'user-a' });
    const occUserB = makeOccurrence({ id: 'occ-b', assigneeId: 'user-b' });

    const resA = await syncTaskReminders({
      userId: 'user-a',
      tasks: [sampleTask],
      occurrences: [occUserA, occUserB],
    });

    expect(resA.scheduled).toHaveLength(1);
    expect(resA.scheduled[0].occurrenceId).toBe('occ-a');
    expect(resA.scheduled[0].assigneeId).toBe('user-a');

    const resB = await syncTaskReminders({
      userId: 'user-b',
      tasks: [sampleTask],
      occurrences: [occUserA],
    });
    expect(resB.scheduled).toHaveLength(0);
  });

  test('não notifica ocorrência concluída e cancela agendamento anterior quando concluída', async () => {
    const occPending = makeOccurrence({ id: 'occ-1', status: 'pending' });
    const first = await syncTaskReminders({
      userId: 'user-a',
      tasks: [sampleTask],
      occurrences: [occPending],
    });
    expect(first.scheduled).toHaveLength(1);

    const occCompleted = makeOccurrence({ id: 'occ-1', status: 'completed' });
    const second = await syncTaskReminders({
      userId: 'user-a',
      tasks: [sampleTask],
      occurrences: [occCompleted],
    });
    expect(second.scheduled).toHaveLength(0);
    expect(second.canceledCount).toBe(1);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('notif-1');
  });

  test('preferência desativada impede novos envios e cancela agendamentos existentes', async () => {
    const occ = makeOccurrence({ id: 'occ-1' });
    await syncTaskReminders({
      userId: 'user-a',
      tasks: [sampleTask],
      occurrences: [occ],
    });

    await setNotificationPreference('user-a', false);
    expect(await getNotificationPreference('user-a')).toBe(false);

    jest.mocked(Notifications.scheduleNotificationAsync).mockClear();
    const res = await syncTaskReminders({
      userId: 'user-a',
      tasks: [sampleTask],
      occurrences: [occ],
    });

    expect(res.skippedReason).toBe('preference_disabled');
    expect(res.scheduled).toHaveLength(0);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  test('prevenção de duplicidade: execução repetida não duplica o lembrete', async () => {
    const occ = makeOccurrence({ id: 'occ-1' });

    await syncTaskReminders({
      userId: 'user-a',
      tasks: [sampleTask],
      occurrences: [occ],
    });
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);

    const second = await syncTaskReminders({
      userId: 'user-a',
      tasks: [sampleTask],
      occurrences: [occ],
    });
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(second.scheduled).toHaveLength(1);
    expect(second.canceledCount).toBe(0);
  });

  test('reavalia ocorrência futura quando o prazo é alterado', async () => {
    const occ1 = makeOccurrence({
      id: 'occ-1',
      dueDate: new Date('2026-11-05T12:00:00Z'),
    });
    await syncTaskReminders({
      userId: 'user-a',
      tasks: [sampleTask],
      occurrences: [occ1],
    });

    const occUpdated = makeOccurrence({
      id: 'occ-1',
      dueDate: new Date('2026-11-10T12:00:00Z'),
    });
    const res = await syncTaskReminders({
      userId: 'user-a',
      tasks: [sampleTask],
      occurrences: [occUpdated],
    });

    expect(res.canceledCount).toBe(1);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('notif-1');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    expect(res.scheduled[0].notificationId).toBe('notif-2');
  });

  test('abertura da ocorrência pelo push extrai occurrenceId, taskId e houseId corretamente', () => {
    const response = {
      notification: {
        request: {
          content: {
            data: {
              occurrenceId: 'occ-99',
              taskId: 'task-10',
              houseId: 'house-5',
            },
          },
        },
      },
    };
    expect(extractOccurrenceTargetFromNotification(response)).toEqual({
      occurrenceId: 'occ-99',
      taskId: 'task-10',
      houseId: 'house-5',
    });
    expect(extractOccurrenceTargetFromNotification({})).toBeNull();
  });

  test('logout desvincula dispositivo e impede recebimento indevido da conta anterior', async () => {
    const occ = makeOccurrence({ id: 'occ-1', assigneeId: 'user-a' });
    await syncTaskReminders({
      userId: 'user-a',
      tasks: [sampleTask],
      occurrences: [occ],
    });

    await unlinkDeviceOnLogout('user-a', 'android');

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('notif-1');
    expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(deleteDoc).toHaveBeenCalledWith(
      expect.objectContaining({ col: 'device_tokens', id: 'user-a_android' }),
    );
  });
});
