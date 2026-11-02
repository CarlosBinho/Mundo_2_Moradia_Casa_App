import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '@/contexts/AuthContext';
import { useSession } from './Session';
import { MainRoutes } from './Finance';
import { Button, Busy, ErrorText, Field, Page, useTheme } from '@/ui/kit';
import * as taskService from '@/services/taskService';
import * as notificationService from '@/services/notificationService';
import { Task, TaskOccurrence, TaskFrequency } from '@/types/task';
import {
  formatCompetence,
  formatDate,
  formatDateTime,
  getCurrentCompetence,
} from '@/utils/formatters';

type Tab = 'pending' | 'mine' | 'history' | 'all';

export function TasksScreen({ route, navigation }: NativeStackScreenProps<MainRoutes, 'Tasks'>) {
  const { styles, colors } = useTheme();
  const { user } = useAuth();
  const { house, members, refresh } = useSession();

  const [tab, setTab] = useState<Tab>('pending');
  const [month, setMonth] = useState(getCurrentCompetence());
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [occurrences, setOccurrences] = useState<TaskOccurrence[]>([]);
  const [monthOccurrences, setMonthOccurrences] = useState<TaskOccurrence[]>([]);
  const [busy, setBusy] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [confirmDeactivateId, setConfirmDeactivateId] = useState<string | null>(null);
  const [selectedOccurrenceId, setSelectedOccurrenceId] = useState<string | null>(
    route.params?.highlightOccurrenceId || null,
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [togglingNotifications, setTogglingNotifications] = useState(false);
  const [revision, setRevision] = useState(0);

  const tasks = allTasks.filter((t) => t.active);
  const activeMembers = members.filter(
    (m) => m.activeAccount !== false && m.displayName !== 'Conta excluída',
  );

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [frequency, setFrequency] = useState<TaskFrequency>('weekly');
  const [customDays, setCustomDays] = useState('3');
  const [selectedMembers, setSelectedMembers] = useState<string[]>(
    activeMembers.map((m) => m.userId),
  );

  useEffect(() => {
    if (route.params?.highlightOccurrenceId) {
      setSelectedOccurrenceId(route.params.highlightOccurrenceId);
      setTab('pending');
    }
  }, [route.params?.highlightOccurrenceId]);

  const loadData = useCallback(() => {
    void revision;
    let live = true;
    setBusy(true);
    setError(null);

    Promise.all([
      taskService.getHouseTasks(house.id, user!.uid, { includeInactive: true }),
      taskService.getCurrentOccurrences(house.id, user!.uid),
      taskService.getHouseOccurrencesByMonth(house.id, user!.uid, month),
      taskService.checkOverdueOccurrences(house.id),
      notificationService.getNotificationPreference(user!.uid),
    ])
      .then(async ([tList, occList, mOccList, , pref]) => {
        if (!live) return;
        setAllTasks(tList);
        setOccurrences(occList);
        setMonthOccurrences(mOccList);
        setNotificationsEnabled(pref);
        if (pref) {
          const permResult = await notificationService.requestAndRegisterPushNotifications(
            user!.uid,
          );
          if (live) {
            setPermissionDenied(permResult.reason === 'permission_denied');
          }
        } else {
          setPermissionDenied(false);
        }
        await notificationService.syncTaskReminders({
          userId: user!.uid,
          tasks: tList.filter((t) => t.active),
          occurrences: occList,
        });
      })
      .catch((e) => {
        if (live) setError((e as Error).message);
      })
      .finally(() => {
        if (live) setBusy(false);
      });

    return () => {
      live = false;
    };
  }, [house.id, user, month, revision]);

  useFocusEffect(loadData);

  function shiftMonth(delta: number) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  async function handleToggleNotifications() {
    if (togglingNotifications || !user) return;
    setTogglingNotifications(true);
    setError(null);
    const nextValue = !notificationsEnabled;
    try {
      await notificationService.setNotificationPreference(user.uid, nextValue);
      setNotificationsEnabled(nextValue);
      if (nextValue) {
        const perm = await notificationService.requestAndRegisterPushNotifications(user.uid);
        setPermissionDenied(perm.reason === 'permission_denied');
      } else {
        setPermissionDenied(false);
      }
      await notificationService.syncTaskReminders({
        userId: user.uid,
        tasks,
        occurrences,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTogglingNotifications(false);
    }
  }

  function getMemberName(userId: string | null | undefined) {
    if (!userId) return 'Morador';
    if (userId === user?.uid) return 'Você';
    const found = members.find((m) => m.userId === userId);
    return found?.displayName || 'Morador';
  }

  function getTaskTitle(taskId: string) {
    const t = allTasks.find((item) => item.id === taskId);
    return t ? t.title : 'Tarefa';
  }

  function getTaskById(taskId: string): Task | undefined {
    return allTasks.find((item) => item.id === taskId);
  }

  function getNextPerson(task: Task | undefined) {
    if (!task || !task.rotationOrder || task.rotationOrder.length === 0) return '';
    const nextIdx = (task.currentRotationIndex + 1) % task.rotationOrder.length;
    const nextId = task.rotationOrder[nextIdx];
    return getMemberName(nextId);
  }

  function getStatusLabel(status: TaskOccurrence['status']) {
    if (status === 'completed') return 'Concluída';
    if (status === 'overdue') return 'Atrasada';
    return 'Pendente';
  }

  function getStatusColor(status: TaskOccurrence['status']) {
    if (status === 'completed') return colors.success;
    if (status === 'overdue') return colors.danger;
    return colors.primary;
  }

  async function handleComplete(occurrenceId: string) {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    try {
      await taskService.completeOccurrence(occurrenceId, user!.uid);
      setRevision((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }

  function toggleMemberSelection(memberId: string) {
    if (selectedMembers.includes(memberId)) {
      if (selectedMembers.length <= 1) {
        setError('A tarefa deve ter pelo menos um participante no rodízio.');
        return;
      }
      setSelectedMembers((prev) => prev.filter((id) => id !== memberId));
    } else {
      setSelectedMembers((prev) => [...prev, memberId]);
    }
  }

  function moveMemberInRotation(memberId: string, direction: -1 | 1) {
    setSelectedMembers((prev) => {
      const idx = prev.indexOf(memberId);
      if (idx === -1) return prev;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, item);
      return copy;
    });
  }

  function resetForm() {
    setTitle('');
    setDescription('');
    setFrequency('weekly');
    setCustomDays('3');
    setSelectedMembers(activeMembers.map((m) => m.userId));
    setCreating(false);
    setEditingTaskId(null);
    setError(null);
  }

  function startEditTask(task: Task) {
    setError(null);
    setConfirmDeactivateId(null);
    setEditingTaskId(task.id);
    setTitle(task.title);
    setDescription(task.description || '');
    setFrequency(task.frequency);
    setCustomDays(task.customIntervalDays ? String(task.customIntervalDays) : '3');
    const validRotation = task.rotationOrder.filter((uid) =>
      activeMembers.some((m) => m.userId === uid),
    );
    setSelectedMembers(
      validRotation.length > 0 ? validRotation : activeMembers.map((m) => m.userId),
    );
    setCreating(true);
  }

  async function handleSaveTask() {
    if (actionBusy) return;
    if (!title.trim()) {
      setError('Título da tarefa é obrigatório.');
      return;
    }
    if (selectedMembers.length === 0) {
      setError('Selecione pelo menos um participante para o rodízio.');
      return;
    }
    const parsedDays = frequency === 'custom' ? parseInt(customDays.trim(), 10) : null;
    if (
      frequency === 'custom' &&
      (parsedDays === null || isNaN(parsedDays) || parsedDays < 1 || parsedDays > 365)
    ) {
      setError('Informe um intervalo válido entre 1 e 365 dias.');
      return;
    }

    setActionBusy(true);
    setError(null);
    try {
      if (editingTaskId) {
        await taskService.updateTask({
          taskId: editingTaskId,
          userId: user!.uid,
          title: title.trim(),
          description: description.trim() || null,
          frequency,
          customIntervalDays: parsedDays,
          rotationOrder: selectedMembers,
        });
      } else {
        await taskService.createTask({
          houseId: house.id,
          userId: user!.uid,
          title: title.trim(),
          description: description.trim() || undefined,
          frequency,
          customIntervalDays: parsedDays,
          rotationOrder: selectedMembers,
        });
      }
      resetForm();
      setRevision((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDeactivateTask(taskId: string) {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    try {
      await taskService.deactivateTask(taskId, user!.uid);
      setConfirmDeactivateId(null);
      if (editingTaskId === taskId) {
        resetForm();
      }
      setRevision((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }

  const displayedOccurrences =
    tab === 'history'
      ? monthOccurrences
      : occurrences.filter((occ) => {
          if (tab === 'mine') {
            return occ.assigneeId === user?.uid;
          }
          return true;
        });

  const selectedOccurrence =
    occurrences.find((o) => o.id === selectedOccurrenceId) ||
    monthOccurrences.find((o) => o.id === selectedOccurrenceId) ||
    null;

  return (
    <Page
      title="Tarefas da casa"
      subtitle="Escalas rotativas para manter a casa no ritmo."
      back={() => navigation.goBack()}
      onRefresh={async () => {
        setError(null);
        try {
          const [, tList, occList, mOccList] = await Promise.all([
            refresh(),
            taskService.getHouseTasks(house.id, user!.uid, { includeInactive: true }),
            taskService.getCurrentOccurrences(house.id, user!.uid),
            taskService.getHouseOccurrencesByMonth(house.id, user!.uid, month),
            taskService.checkOverdueOccurrences(house.id),
          ]);
          setAllTasks(tList);
          setOccurrences(occList);
          setMonthOccurrences(mOccList);
          await notificationService.syncTaskReminders({
            userId: user!.uid,
            tasks: tList.filter((t) => t.active),
            occurrences: occList,
          });
        } catch (e) {
          setError((e as Error).message);
        }
      }}
    >
      {/* Abas */}
      <View style={styles.tabs}>
        <Pressable
          onPress={() => setTab('pending')}
          style={[
            { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
            tab === 'pending' && { backgroundColor: colors.surface },
          ]}
        >
          <Text
            style={[
              styles.heading,
              { fontSize: 12 },
              tab === 'pending' && { color: colors.primary },
            ]}
          >
            Pendentes
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('mine')}
          style={[
            { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
            tab === 'mine' && { backgroundColor: colors.surface },
          ]}
        >
          <Text
            style={[styles.heading, { fontSize: 12 }, tab === 'mine' && { color: colors.primary }]}
          >
            Minhas
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('history')}
          style={[
            { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
            tab === 'history' && { backgroundColor: colors.surface },
          ]}
        >
          <Text
            style={[
              styles.heading,
              { fontSize: 12 },
              tab === 'history' && { color: colors.primary },
            ]}
          >
            Histórico
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('all')}
          style={[
            { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
            tab === 'all' && { backgroundColor: colors.surface },
          ]}
        >
          <Text
            style={[styles.heading, { fontSize: 12 }, tab === 'all' && { color: colors.primary }]}
          >
            Cadastradas
          </Text>
        </Pressable>
      </View>

      {/* Preferência de Lembretes e Notificações */}
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heading}>Lembretes de tarefas</Text>
            <Text style={styles.sub}>
              {notificationsEnabled
                ? 'Você receberá lembretes das tarefas atribuídas a você.'
                : 'Os lembretes automáticos estão desativados para sua conta.'}
            </Text>
          </View>
          <Button
            title={notificationsEnabled ? '🔔 Ativados' : '🔕 Desativados'}
            secondary={!notificationsEnabled}
            disabled={togglingNotifications}
            onPress={() => void handleToggleNotifications()}
          />
        </View>
        {permissionDenied && (
          <Text style={[styles.sub, { color: colors.warning }]}>
            A permissão de notificações do sistema está desativada neste aparelho. O aplicativo
            continua funcionando normalmente; ative nas configurações do sistema se quiser receber
            alertas.
          </Text>
        )}
      </View>

      <ErrorText message={error} />

      {/* Botão de Nova Tarefa / Formulário */}
      {!creating ? (
        <Button
          title="+ Nova tarefa"
          secondary
          onPress={() => {
            resetForm();
            setCreating(true);
          }}
        />
      ) : (
        <View style={[styles.card, { borderColor: colors.primary }]}>
          <Text style={styles.heading}>{editingTaskId ? 'Editar Tarefa' : 'Nova Tarefa'}</Text>
          <Field
            label="Título da tarefa"
            placeholder="Ex: Lavar a louça, Tirar o lixo"
            value={title}
            onChangeText={setTitle}
          />
          <Field
            label="Descrição (opcional)"
            placeholder="Orientações ou detalhes"
            value={description}
            onChangeText={setDescription}
          />

          <Text style={styles.label}>Frequência da escala</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(
              [
                { value: 'daily', label: 'Diária' },
                { value: 'weekly', label: 'Semanal' },
                { value: 'biweekly', label: 'Quinzenal' },
                { value: 'monthly', label: 'Mensal' },
                { value: 'custom', label: 'Personalizada' },
              ] as const
            ).map((opt) => (
              <Button
                key={opt.value}
                title={opt.label}
                secondary={frequency !== opt.value}
                onPress={() => setFrequency(opt.value)}
              />
            ))}
          </View>
          {frequency === 'custom' && (
            <Field
              label="Repetir a cada quantos dias? (1 a 365)"
              placeholder="Ex: 3"
              value={customDays}
              onChangeText={setCustomDays}
              keyboardType="number-pad"
            />
          )}

          <Text style={styles.label}>Ordem do rodízio (participantes)</Text>
          <Text style={styles.sub}>
            Selecione quem participa e ajuste a ordem da fila com as setas ↑ ↓:
          </Text>
          {activeMembers.map((m) => {
            const orderIdx = selectedMembers.indexOf(m.userId);
            const isSelected = orderIdx !== -1;
            return (
              <View
                key={m.userId}
                style={[
                  styles.card,
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  },
                  isSelected && { borderColor: colors.primary, backgroundColor: colors.soft },
                ]}
              >
                <Pressable
                  onPress={() => toggleMemberSelection(m.userId)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}
                >
                  <Text style={[styles.heading, { flex: 1 }]} numberOfLines={1}>
                    {isSelected ? `${orderIdx + 1}º · ` : ''}
                    {m.displayName}
                    {m.userId === user?.uid ? ' (você)' : ''}
                  </Text>
                </Pressable>

                {isSelected && selectedMembers.length > 1 && (
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Subir ${m.displayName} na ordem`}
                      disabled={orderIdx === 0}
                      onPress={() => moveMemberInRotation(m.userId, -1)}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 6,
                        borderRadius: 6,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        opacity: orderIdx === 0 ? 0.4 : 1,
                      }}
                    >
                      <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 12 }}>↑</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Descer ${m.displayName} na ordem`}
                      disabled={orderIdx === selectedMembers.length - 1}
                      onPress={() => moveMemberInRotation(m.userId, 1)}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 6,
                        borderRadius: 6,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        opacity: orderIdx === selectedMembers.length - 1 ? 0.4 : 1,
                      }}
                    >
                      <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 12 }}>↓</Text>
                    </Pressable>
                  </View>
                )}

                <Pressable
                  onPress={() => toggleMemberSelection(m.userId)}
                  style={{
                    backgroundColor: isSelected ? colors.primary : colors.surface,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                    borderWidth: isSelected ? 0 : 1,
                    borderColor: colors.border,
                  }}
                >
                  <Text
                    style={{
                      color: isSelected ? colors.onPrimary : colors.muted,
                      fontWeight: '700',
                      fontSize: 12,
                    }}
                  >
                    {isSelected ? '✓ Incluso' : '+ Adicionar'}
                  </Text>
                </Pressable>
              </View>
            );
          })}

          <Button
            title={
              actionBusy
                ? 'Salvando...'
                : editingTaskId
                  ? 'Salvar alterações'
                  : 'Criar tarefa com rodízio'
            }
            disabled={actionBusy}
            onPress={() => void handleSaveTask()}
          />
          <Button
            title="Cancelar"
            secondary
            disabled={actionBusy}
            onPress={() => {
              resetForm();
            }}
          />
        </View>
      )}

      {/* Detalhes da Ocorrência Selecionada */}
      {selectedOccurrence && tab !== 'all' && (
        <View style={[styles.card, { borderColor: colors.primary, borderWidth: 2 }]}>
          <View style={styles.row}>
            <Text style={[styles.heading, { flex: 1 }]}>
              Detalhes: {getTaskTitle(selectedOccurrence.taskId)}
            </Text>
            <Text
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: getStatusColor(selectedOccurrence.status),
              }}
            >
              {getStatusLabel(selectedOccurrence.status)}
            </Text>
          </View>

          {(() => {
            const detailTask = getTaskById(selectedOccurrence.taskId);
            return (
              <>
                {detailTask && !detailTask.active && (
                  <Text style={[styles.sub, { fontStyle: 'italic' }]}>
                    (Tarefa desativada — registro histórico preservado)
                  </Text>
                )}
                {!!detailTask?.description && (
                  <Text style={styles.sub}>Instruções: {detailTask.description}</Text>
                )}
                <Text style={styles.sub}>
                  Responsável: {getMemberName(selectedOccurrence.assigneeId)}
                </Text>
                <Text style={styles.sub}>
                  Prazo limite: {formatDate(selectedOccurrence.dueDate)}
                </Text>
                <Text style={styles.sub}>
                  Gerada em: {formatDateTime(selectedOccurrence.createdAt)}
                </Text>
                {selectedOccurrence.status === 'completed' && selectedOccurrence.completedAt && (
                  <Text style={[styles.sub, { color: colors.success, fontWeight: '600' }]}>
                    Concluída em {formatDateTime(selectedOccurrence.completedAt)} por{' '}
                    {getMemberName(selectedOccurrence.completedBy || selectedOccurrence.assigneeId)}
                  </Text>
                )}
                {detailTask && (
                  <>
                    <Text style={styles.sub}>
                      Periodicidade:{' '}
                      {taskService.formatTaskFrequency(
                        detailTask.frequency,
                        detailTask.customIntervalDays,
                      )}
                    </Text>
                    <Text style={styles.sub}>
                      Fila do rodízio:{' '}
                      {detailTask.rotationOrder.map((uid) => getMemberName(uid)).join(' ➔ ')}
                    </Text>
                    {detailTask.active && (
                      <Text style={styles.sub}>
                        Próximo responsável: {getNextPerson(detailTask)}
                      </Text>
                    )}
                  </>
                )}
              </>
            );
          })()}

          {selectedOccurrence.status !== 'completed' &&
            selectedOccurrence.assigneeId === user?.uid && (
              <Button
                title={actionBusy ? 'Atualizando...' : '✓ Marcar ocorrência como concluída'}
                disabled={actionBusy}
                onPress={() => void handleComplete(selectedOccurrence.id)}
              />
            )}
          <Button title="Fechar detalhes" secondary onPress={() => setSelectedOccurrenceId(null)} />
        </View>
      )}

      {/* Conteúdo da Aba selecionada */}
      {busy ? (
        <Busy />
      ) : tab === 'all' ? (
        <>
          <Text style={styles.heading}>Tarefas configuradas na casa</Text>
          {tasks.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.sub}>Nenhuma tarefa ativa cadastrada no momento.</Text>
            </View>
          ) : (
            tasks.map((task) => {
              const isConfirmingDeactivate = confirmDeactivateId === task.id;
              return (
                <View key={task.id} style={styles.card}>
                  <View style={styles.row}>
                    <Text style={[styles.heading, { flex: 1 }]}>{task.title}</Text>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: colors.primary,
                        textTransform: 'uppercase',
                      }}
                    >
                      {taskService.formatTaskFrequency(task.frequency, task.customIntervalDays)}
                    </Text>
                  </View>
                  {!!task.description && <Text style={styles.sub}>{task.description}</Text>}
                  <Text style={styles.sub}>
                    Rodízio: {task.rotationOrder.map((uid) => getMemberName(uid)).join(' ➔ ')}
                  </Text>
                  <Text style={styles.sub}>Próximo na fila: {getNextPerson(task)}</Text>

                  {!isConfirmingDeactivate ? (
                    <View style={[styles.row, { marginTop: 4 }]}>
                      <View style={{ flex: 1 }}>
                        <Button
                          title="Editar"
                          secondary
                          disabled={actionBusy}
                          onPress={() => startEditTask(task)}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Button
                          title="Desativar"
                          secondary
                          disabled={actionBusy}
                          onPress={() => {
                            setError(null);
                            setConfirmDeactivateId(task.id);
                          }}
                        />
                      </View>
                    </View>
                  ) : (
                    <View style={[styles.card, { borderColor: colors.danger, marginTop: 8 }]}>
                      <Text style={styles.heading}>Desativar &ldquo;{task.title}&rdquo;?</Text>
                      <Text style={styles.sub}>
                        Esta tarefa sairá da lista de tarefas ativas e não gerará novas escalas.
                      </Text>
                      <Button
                        title={actionBusy ? 'Desativando...' : 'Sim, desativar tarefa'}
                        danger
                        disabled={actionBusy}
                        onPress={() => void handleDeactivateTask(task.id)}
                      />
                      <Button
                        title="Cancelar"
                        secondary
                        disabled={actionBusy}
                        onPress={() => setConfirmDeactivateId(null)}
                      />
                    </View>
                  )}
                </View>
              );
            })
          )}
        </>
      ) : (
        <>
          {tab === 'history' && (
            <>
              <View style={[styles.card, styles.row]}>
                <Button title="‹" secondary onPress={() => shiftMonth(-1)} />
                <Text accessibilityLabel="Mês consultado" style={styles.heading}>
                  {formatCompetence(month)}
                </Text>
                <Button title="›" secondary onPress={() => shiftMonth(1)} />
              </View>
              <View style={[styles.card, styles.row]}>
                <Text style={[styles.sub, { color: colors.success, fontWeight: '700' }]}>
                  Concluídas: {monthOccurrences.filter((o) => o.status === 'completed').length}
                </Text>
                <Text style={[styles.sub, { color: colors.primary, fontWeight: '700' }]}>
                  Pendentes: {monthOccurrences.filter((o) => o.status === 'pending').length}
                </Text>
                <Text style={[styles.sub, { color: colors.danger, fontWeight: '700' }]}>
                  Atrasadas: {monthOccurrences.filter((o) => o.status === 'overdue').length}
                </Text>
              </View>
            </>
          )}

          <Text style={styles.heading}>
            {tab === 'mine'
              ? 'Suas tarefas pendentes'
              : tab === 'history'
                ? `Ocorrências de ${formatCompetence(month)}`
                : 'Escala atual da casa'}
          </Text>
          {displayedOccurrences.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.sub}>
                {tab === 'mine'
                  ? 'Você não tem tarefas pendentes. Parabéns!'
                  : tab === 'history'
                    ? 'Nenhuma ocorrência registrada neste mês.'
                    : 'Nenhuma ocorrência pendente no momento.'}
              </Text>
            </View>
          ) : (
            displayedOccurrences.map((occ) => {
              const taskObj = getTaskById(occ.taskId);
              const isMine = occ.assigneeId === user?.uid;
              const isOverdue = occ.status === 'overdue';
              const isCompleted = occ.status === 'completed';
              const isHighlighted = selectedOccurrenceId === occ.id;

              return (
                <Pressable
                  key={occ.id}
                  onPress={() => setSelectedOccurrenceId(isHighlighted ? null : occ.id)}
                  style={[
                    styles.card,
                    isOverdue && { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
                    isHighlighted && { borderColor: colors.primary, borderWidth: 2 },
                  ]}
                >
                  <View style={styles.row}>
                    <Text style={[styles.heading, { flex: 1 }]}>{getTaskTitle(occ.taskId)}</Text>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: getStatusColor(occ.status),
                      }}
                    >
                      {getStatusLabel(occ.status)}
                    </Text>
                  </View>

                  <Text style={styles.sub}>Prazo limite: {formatDate(occ.dueDate)}</Text>
                  <Text style={styles.sub}>
                    Responsável:{' '}
                    <Text style={{ fontWeight: '600', color: colors.ink }}>
                      {getMemberName(occ.assigneeId)}
                    </Text>
                  </Text>
                  {isCompleted && occ.completedAt && (
                    <Text style={[styles.sub, { color: colors.success }]}>
                      Concluída em {formatDateTime(occ.completedAt)} por{' '}
                      {getMemberName(occ.completedBy || occ.assigneeId)}
                    </Text>
                  )}
                  {!isCompleted && taskObj && taskObj.active && (
                    <Text style={styles.sub}>Próximo após conclusão: {getNextPerson(taskObj)}</Text>
                  )}
                  <Text style={[styles.sub, { fontSize: 12, color: colors.primary }]}>
                    {isHighlighted ? '▲ Ocultar detalhes' : '▼ Toque para ver detalhes'}
                  </Text>

                  {!isCompleted && isMine ? (
                    <Button
                      title={actionBusy ? 'Atualizando...' : '✓ Marcar como concluída'}
                      disabled={actionBusy}
                      onPress={() => void handleComplete(occ.id)}
                    />
                  ) : !isCompleted ? (
                    <Text style={[styles.sub, { fontStyle: 'italic', marginTop: 4 }]}>
                      Aguardando conclusão de {getMemberName(occ.assigneeId)}.
                    </Text>
                  ) : null}
                </Pressable>
              );
            })
          )}
        </>
      )}
    </Page>
  );
}
