import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '@/config/firebase';
import { DevicePlatform, DeviceToken, TaskReminderPayload } from '@/types/device';
import { Task, TaskOccurrence } from '@/types/task';
import { formatDate } from '@/utils/formatters';

const DEVICE_TOKENS_COLLECTION = 'device_tokens';
const PREF_KEY_PREFIX = '@moradia/notifications-enabled:';
const SCHEDULED_KEY_PREFIX = '@moradia/scheduled-reminders:';

export interface ScheduledReminderEntry {
  notificationId: string;
  occurrenceId: string;
  taskId: string;
  assigneeId: string;
  dueTimeMs: number;
  signature: string;
}

export interface SyncRemindersResult {
  scheduled: ScheduledReminderEntry[];
  canceledCount: number;
  skippedReason?: 'preference_disabled' | 'no_user';
}

export function getCurrentPlatform(): DevicePlatform {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

/**
 * Valida se o token do dispositivo é uma string não vazia e sem espaços inválidos.
 */
export function isValidDeviceToken(token: unknown): token is string {
  if (typeof token !== 'string') return false;
  const trimmed = token.trim();
  if (trimmed.length < 8) return false;
  if (/\s/.test(trimmed)) return false;
  return true;
}

/**
 * Monta a assinatura determinística de um lembrete para impedir envios/agendamentos duplicados
 * e detectar alterações em ocorrências futuras (responsável ou prazo).
 */
export function buildReminderSignature(occ: Pick<TaskOccurrence, 'id' | 'assigneeId' | 'dueDate'>) {
  return `${occ.id}:${occ.assigneeId}:${occ.dueDate.getTime()}`;
}

/**
 * Registra ou atualiza o token do dispositivo do usuário no Firestore.
 * Rejeita e limpa tokens inválidos.
 */
export async function registerDeviceToken(
  userId: string,
  token: string,
  platform: DevicePlatform = getCurrentPlatform(),
  notificationsEnabled = true,
): Promise<DeviceToken> {
  if (!userId || !userId.trim()) {
    throw new Error('Usuário obrigatório para registrar dispositivo');
  }

  const docId = `${userId}_${platform}`;
  const ref = doc(db, DEVICE_TOKENS_COLLECTION, docId);

  if (!isValidDeviceToken(token)) {
    await deleteDoc(ref).catch(() => {});
    throw new Error('Token de notificação inválido');
  }

  const cleanToken = token.trim();
  const now = new Date();

  await setDoc(ref, {
    userId,
    token: cleanToken,
    platform,
    notificationsEnabled,
    updatedAt: serverTimestamp(),
  });

  return {
    userId,
    token: cleanToken,
    platform,
    notificationsEnabled,
    updatedAt: now,
  };
}

/**
 * Consulta o registro de token do dispositivo do usuário no Firestore.
 */
export async function getDeviceToken(
  userId: string,
  platform: DevicePlatform = getCurrentPlatform(),
): Promise<DeviceToken | null> {
  if (!userId) return null;
  const ref = doc(db, DEVICE_TOKENS_COLLECTION, `${userId}_${platform}`);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    userId: data.userId as string,
    token: data.token as string,
    platform: (data.platform as DevicePlatform) || platform,
    notificationsEnabled:
      typeof data.notificationsEnabled === 'boolean' ? data.notificationsEnabled : true,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : new Date(),
  };
}

/**
 * Consulta a preferência de notificações de tarefas do usuário (padrão: true).
 */
export async function getNotificationPreference(userId: string): Promise<boolean> {
  if (!userId) return false;
  try {
    const stored = await AsyncStorage.getItem(`${PREF_KEY_PREFIX}${userId}`);
    if (stored === 'true') return true;
    if (stored === 'false') return false;
  } catch {
    // Fallback para Firestore ou padrão
  }

  try {
    const device = await getDeviceToken(userId);
    if (device && typeof device.notificationsEnabled === 'boolean') {
      await AsyncStorage.setItem(
        `${PREF_KEY_PREFIX}${userId}`,
        String(device.notificationsEnabled),
      ).catch(() => {});
      return device.notificationsEnabled;
    }
  } catch {
    // Ignorar falha de rede ao ler preferência
  }

  return true;
}

/**
 * Salva a preferência de notificações do usuário.
 * Se desativada, cancela imediatamente todos os lembretes agendados para impedir novos envios.
 */
export async function setNotificationPreference(userId: string, enabled: boolean): Promise<void> {
  if (!userId) return;
  await AsyncStorage.setItem(`${PREF_KEY_PREFIX}${userId}`, String(enabled)).catch(() => {});

  const platform = getCurrentPlatform();
  const ref = doc(db, DEVICE_TOKENS_COLLECTION, `${userId}_${platform}`);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      await setDoc(ref, {
        ...data,
        notificationsEnabled: enabled,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Preferência local já foi persistida mesmo sem rede
  }

  if (!enabled) {
    await cancelAllTaskReminders(userId);
  }
}

/**
 * Solicita permissão do sistema operacional sem bloquear o aplicativo caso seja negada
 * ou não suportada (ex: navegador sem suporte), e registra o token quando permitido.
 */
export async function requestAndRegisterPushNotifications(userId: string): Promise<{
  granted: boolean;
  token: string | null;
  reason?: 'permission_denied' | 'unsupported' | 'preference_disabled';
}> {
  const enabled = await getNotificationPreference(userId);
  if (!enabled) {
    return { granted: false, token: null, reason: 'preference_disabled' };
  }

  if (Platform.OS === 'web') {
    return { granted: false, token: null, reason: 'unsupported' };
  }

  try {
    const currentPerm = await Notifications.getPermissionsAsync();
    let finalStatus = currentPerm.status;

    if (finalStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return { granted: false, token: null, reason: 'permission_denied' };
    }

    let rawToken: string | null = null;
    try {
      // O token do Expo precisa do id do projeto no EAS (gerado por `eas init`).
      const projectId =
        (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ??
        Constants.easConfig?.projectId;
      const expoToken = await Notifications.getExpoPushTokenAsync(
        projectId ? { projectId } : undefined,
      );
      if (expoToken?.data && isValidDeviceToken(expoToken.data)) {
        rawToken = expoToken.data;
      }
    } catch {
      try {
        const deviceToken = await Notifications.getDevicePushTokenAsync();
        if (deviceToken?.data && isValidDeviceToken(String(deviceToken.data))) {
          rawToken = String(deviceToken.data);
        }
      } catch {
        // Ambiente local (ex: emulador sem credenciais FCM embarcadas)
      }
    }

    if (!rawToken) {
      rawToken = `local-${getCurrentPlatform()}-${userId}`;
    }

    await registerDeviceToken(userId, rawToken, getCurrentPlatform(), true);
    return { granted: true, token: rawToken };
  } catch {
    return { granted: false, token: null, reason: 'unsupported' };
  }
}

async function loadScheduledMap(userId: string): Promise<Record<string, ScheduledReminderEntry>> {
  try {
    const raw = await AsyncStorage.getItem(`${SCHEDULED_KEY_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function saveScheduledMap(
  userId: string,
  map: Record<string, ScheduledReminderEntry>,
): Promise<void> {
  try {
    await AsyncStorage.setItem(`${SCHEDULED_KEY_PREFIX}${userId}`, JSON.stringify(map));
  } catch {
    // Ignorar falha de armazenamento local
  }
}

async function cancelSingleNotification(notificationId: string): Promise<void> {
  if (!notificationId || Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Ignorar caso já tenha sido disparada ou cancelada
  }
}

/**
 * Cancela todos os lembretes de tarefas agendados para o usuário atual.
 */
export async function cancelAllTaskReminders(userId: string): Promise<void> {
  const existingMap = await loadScheduledMap(userId);
  for (const entry of Object.values(existingMap)) {
    await cancelSingleNotification(entry.notificationId);
  }
  if (Platform.OS !== 'web') {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch {
      // Ignorar em ambientes sem suporte nativo
    }
  }
  await AsyncStorage.removeItem(`${SCHEDULED_KEY_PREFIX}${userId}`).catch(() => {});
}

/**
 * Calcula a data/hora de disparo do lembrete respeitando o fuso horário.
 * Dispara às 09:00 da data de vencimento (ou em 5 segundos se o prazo já estiver próximo/vencido).
 */
export function computeReminderTriggerDate(dueDate: Date, now: Date = new Date()): Date {
  const reminderDate = new Date(dueDate.getTime());
  reminderDate.setHours(9, 0, 0, 0);
  if (reminderDate.getTime() <= now.getTime()) {
    return new Date(now.getTime() + 5000);
  }
  return reminderDate;
}

/**
 * Sincroniza e reavalia os lembretes de ocorrências de tarefas para o usuário autenticado:
 * - Respeita preferência de notificações (se desativada, não agenda e cancela pendentes)
 * - Envia apenas ao responsável correto (assigneeId === userId)
 * - Não notifica ocorrências concluídas ou de tarefas desativadas
 * - Evita duplicidade em execuções repetidas usando assinatura determinística
 * - Reavalia ocorrências futuras caso prazo ou responsável tenha mudado
 * - Inclui identificação da ocorrência (occurrenceId, taskId, houseId) sem expor dados sensíveis
 */
export async function syncTaskReminders(params: {
  userId: string;
  tasks: Task[];
  occurrences: TaskOccurrence[];
  now?: Date;
}): Promise<SyncRemindersResult> {
  const { userId, tasks, occurrences, now = new Date() } = params;
  if (!userId) {
    return { scheduled: [], canceledCount: 0, skippedReason: 'no_user' };
  }

  const enabled = await getNotificationPreference(userId);
  if (!enabled) {
    const existing = await loadScheduledMap(userId);
    const canceledCount = Object.keys(existing).length;
    await cancelAllTaskReminders(userId);
    return { scheduled: [], canceledCount, skippedReason: 'preference_disabled' };
  }

  const activeTasksById = new Map<string, Task>();
  for (const t of tasks) {
    if (t.active) {
      activeTasksById.set(t.id, t);
    }
  }

  const existingMap = await loadScheduledMap(userId);
  const nextMap: Record<string, ScheduledReminderEntry> = {};
  let canceledCount = 0;

  // Filtrar apenas ocorrências não concluídas, de tarefas ativas, cujo responsável é o usuário atual
  const eligibleOccurrences = occurrences.filter(
    (occ) =>
      occ.assigneeId === userId && occ.status !== 'completed' && activeTasksById.has(occ.taskId),
  );

  const eligibleIds = new Set(eligibleOccurrences.map((occ) => occ.id));

  // Cancelar lembretes antigos que foram concluídos, desativados ou passaram para outro morador
  for (const [occId, entry] of Object.entries(existingMap)) {
    if (!eligibleIds.has(occId)) {
      await cancelSingleNotification(entry.notificationId);
      canceledCount++;
    }
  }

  // Agendar ou preservar lembretes elegíveis sem duplicar
  for (const occ of eligibleOccurrences) {
    const signature = buildReminderSignature(occ);
    const previous = existingMap[occ.id];

    // Se já está agendado com a mesma assinatura (mesma ocorrência, responsável e prazo), não duplica
    if (previous && previous.signature === signature) {
      nextMap[occ.id] = previous;
      continue;
    }

    // Se a ocorrência futura sofreu alteração de prazo ou responsável, cancela o agendamento anterior
    if (previous) {
      await cancelSingleNotification(previous.notificationId);
      canceledCount++;
    }

    const task = activeTasksById.get(occ.taskId)!;
    const payload: TaskReminderPayload = {
      occurrenceId: occ.id,
      taskId: occ.taskId,
      houseId: occ.houseId,
    };

    const triggerDate = computeReminderTriggerDate(occ.dueDate, now);
    let notificationId = `local-reminder-${occ.id}`;

    if (Platform.OS !== 'web') {
      try {
        notificationId = await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Lembrete de tarefa da casa',
            body: `${task.title} · Prazo: ${formatDate(occ.dueDate)}`,
            data: payload as unknown as Record<string, unknown>,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: triggerDate,
          },
        });
      } catch {
        // Fallback seguro caso o agendador nativo não esteja disponível no ambiente
        notificationId = `local-reminder-${occ.id}`;
      }
    }

    nextMap[occ.id] = {
      notificationId,
      occurrenceId: occ.id,
      taskId: occ.taskId,
      assigneeId: occ.assigneeId,
      dueTimeMs: occ.dueDate.getTime(),
      signature,
    };
  }

  await saveScheduledMap(userId, nextMap);

  return {
    scheduled: Object.values(nextMap),
    canceledCount,
  };
}

/**
 * Extrai a identificação da ocorrência a partir do toque em uma notificação (push/local).
 */
export function extractOccurrenceTargetFromNotification(
  responseOrData: unknown,
): TaskReminderPayload | null {
  if (!responseOrData || typeof responseOrData !== 'object') return null;

  const obj = responseOrData as Record<string, unknown>;

  // Formato NotificationResponse do expo-notifications
  const notification = obj.notification as Record<string, unknown> | undefined;
  const request = notification?.request as Record<string, unknown> | undefined;
  const content = request?.content as Record<string, unknown> | undefined;
  const candidate = (content?.data ?? obj.data ?? obj) as Record<string, unknown> | undefined;

  if (!candidate || typeof candidate !== 'object') return null;

  const occurrenceId =
    typeof candidate.occurrenceId === 'string' ? candidate.occurrenceId.trim() : '';
  if (!occurrenceId) return null;

  return {
    occurrenceId,
    taskId: typeof candidate.taskId === 'string' ? candidate.taskId : '',
    houseId: typeof candidate.houseId === 'string' ? candidate.houseId : '',
  };
}

/**
 * Desvincula o dispositivo e cancela todos os lembretes no logout (ou exclusão de conta)
 * para impedir que a conta anterior continue recebendo notificações.
 */
export async function unlinkDeviceOnLogout(
  userId: string,
  platform: DevicePlatform = getCurrentPlatform(),
): Promise<void> {
  if (!userId) return;
  await cancelAllTaskReminders(userId);
  const ref = doc(db, DEVICE_TOKENS_COLLECTION, `${userId}_${platform}`);
  await deleteDoc(ref).catch(() => {});
}
