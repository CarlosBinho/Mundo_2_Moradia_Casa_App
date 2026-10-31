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
import { formatDate } from '@/utils/formatters';

type Tab = 'pending' | 'mine' | 'all';

export function TasksScreen({ route, navigation }: NativeStackScreenProps<MainRoutes, 'Tasks'>) {
  const { styles, colors } = useTheme();
  const { user } = useAuth();
  const { house, members, refresh } = useSession();

  const [tab, setTab] = useState<Tab>('pending');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [occurrences, setOccurrences] = useState<TaskOccurrence[]>([]);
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

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [frequency, setFrequency] = useState<TaskFrequency>('weekly');
  const [customDays, setCustomDays] = useState('3');
  const [selectedMembers, setSelectedMembers] = useState<string[]>(members.map((m) => m.userId));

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
      taskService.getHouseTasks(house.id, user!.uid),
      taskService.getCurrentOccurrences(house.id, user!.uid),
      taskService.checkOverdueOccurrences(house.id),
      notificationService.getNotificationPreference(user!.uid),
    ])
      .then(async ([tList, occList, , pref]) => {
        if (!live) return;
        setTasks(tList);
        setOccurrences(occList);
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
          tasks: tList,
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
  }, [house.id, user, revision]);

  useFocusEffect(loadData);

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

  function getMemberName(userId: string) {
    if (userId === user?.uid) return 'Você';
    const found = members.find((m) => m.userId === userId);
    return found?.displayName || 'Morador';
  }

  function getTaskTitle(taskId: string) {
    const t = tasks.find((item) => item.id === taskId);
    return t ? t.title : 'Tarefa';
  }

  function getNextPerson(task: Task | undefined) {
    if (!task || !task.rotationOrder || task.rotationOrder.length === 0) return '';
    const nextIdx = (task.currentRotationIndex + 1) % task.rotationOrder.length;
    const nextId = task.rotationOrder[nextIdx];
    return getMemberName(nextId);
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

  function resetForm() {
    setTitle('');
    setDescription('');
    setFrequency('weekly');
    setCustomDays('3');
    setSelectedMembers(members.map((m) => m.userId));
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
    setSelectedMembers(
      task.rotationOrder.length > 0 ? task.rotationOrder : members.map((m) => m.userId),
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

  const displayedOccurrences = occurrences.filter((occ) => {
    if (tab === 'mine') {
      return occ.assigneeId === user?.uid;
    }
    return true;
  });

  return (
    <Page
      title="Tarefas da casa"
      subtitle="Escalas rotativas para manter a casa no ritmo."
      back={() => navigation.goBack()}
      onRefresh={async () => {
        setError(null);
        try {
          const [, tList, occList] = await Promise.all([
            refresh(),
            taskService.getHouseTasks(house.id, user!.uid),
            taskService.getCurrentOccurrences(house.id, user!.uid),
            taskService.checkOverdueOccurrences(house.id),
          ]);
          setTasks(tList);
          setOccurrences(occList);
          await notificationService.syncTaskReminders({
            userId: user!.uid,
            tasks: tList,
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
              { fontSize: 13 },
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
            style={[styles.heading, { fontSize: 13 }, tab === 'mine' && { color: colors.primary }]}
          >
            Minhas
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
            style={[styles.heading, { fontSize: 13 }, tab === 'all' && { color: colors.primary }]}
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
          <Text style={styles.sub}>A escala alternará automaticamente entre os selecionados:</Text>
          {members.map((m) => {
            const isSelected = selectedMembers.includes(m.userId);
            return (
              <Pressable
                key={m.userId}
                onPress={() => toggleMemberSelection(m.userId)}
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
                <Text style={[styles.heading, { flex: 1 }]} numberOfLines={1}>
                  {m.displayName}
                  {m.userId === user?.uid ? ' (você)' : ''}
                </Text>
                <View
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
                </View>
              </Pressable>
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
          <Text style={styles.heading}>
            {tab === 'mine' ? 'Suas tarefas pendentes' : 'Escala atual da casa'}
          </Text>
          {displayedOccurrences.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.sub}>
                {tab === 'mine'
                  ? 'Você não tem tarefas pendentes. Parabéns!'
                  : 'Nenhuma ocorrência pendente no momento.'}
              </Text>
            </View>
          ) : (
            displayedOccurrences.map((occ) => {
              const taskObj = tasks.find((t) => t.id === occ.taskId);
              const isMine = occ.assigneeId === user?.uid;
              const isOverdue = occ.status === 'overdue';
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
                    <Text style={styles.heading}>{getTaskTitle(occ.taskId)}</Text>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: isOverdue ? colors.danger : colors.primary,
                      }}
                    >
                      {isOverdue ? 'Atrasada' : 'No prazo'}
                    </Text>
                  </View>

                  <Text style={styles.sub}>Prazo limite: {formatDate(occ.dueDate)}</Text>
                  <Text style={styles.sub}>
                    Responsável da vez:{' '}
                    <Text style={{ fontWeight: '600', color: colors.ink }}>
                      {getMemberName(occ.assigneeId)}
                    </Text>
                  </Text>
                  {taskObj && (
                    <Text style={styles.sub}>Próximo após conclusão: {getNextPerson(taskObj)}</Text>
                  )}

                  {isHighlighted && taskObj && (
                    <View
                      style={{
                        marginTop: 6,
                        paddingTop: 8,
                        borderTopWidth: 1,
                        borderTopColor: colors.border,
                        gap: 4,
                      }}
                    >
                      <Text style={[styles.sub, { fontWeight: '700', color: colors.ink }]}>
                        Detalhes da ocorrência
                      </Text>
                      {!!taskObj.description && (
                        <Text style={styles.sub}>Instruções: {taskObj.description}</Text>
                      )}
                      <Text style={styles.sub}>
                        Frequência:{' '}
                        {taskService.formatTaskFrequency(
                          taskObj.frequency,
                          taskObj.customIntervalDays,
                        )}
                      </Text>
                      <Text style={styles.sub}>
                        Fila do rodízio:{' '}
                        {taskObj.rotationOrder.map((uid) => getMemberName(uid)).join(' ➔ ')}
                      </Text>
                    </View>
                  )}

                  {isMine ? (
                    <Button
                      title={actionBusy ? 'Atualizando...' : '✓ Marcar como concluída'}
                      disabled={actionBusy}
                      onPress={() => void handleComplete(occ.id)}
                    />
                  ) : (
                    <Text style={[styles.sub, { fontStyle: 'italic', marginTop: 4 }]}>
                      Aguardando conclusão de {getMemberName(occ.assigneeId)}.
                    </Text>
                  )}
                </Pressable>
              );
            })
          )}
        </>
      )}
    </Page>
  );
}
