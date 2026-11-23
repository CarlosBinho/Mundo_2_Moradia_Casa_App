import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '@/contexts/AuthContext';
import { useSession } from './Session';
import { useNudgeSender } from './Nudges';
import { MainRoutes } from './Finance';
import {
  Badge,
  Button,
  Busy,
  ErrorText,
  Field,
  IconButton,
  MonthSwitcher,
  Page,
  Row,
  Section,
  Sheet,
  Segmented,
  useTheme,
} from '@/ui/kit';
import { EmptyState } from '@/ui/EmptyState';
import { AccountButton } from '@/ui/AccountButton';
import { Avatar } from '@/ui/Avatar';
import { DesignIcon } from '@/ui/DesignIcon';
import { useActionSheet } from '@/ui/ActionSheet';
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

export function TasksScreen({ route }: NativeStackScreenProps<MainRoutes, 'Tasks'>) {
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

  // Atalho "Tarefa" do Início: abre direto a folha de nova tarefa.
  useEffect(() => {
    if (route.params?.create) {
      setEditingTaskId(null);
      setCreating(true);
    }
  }, [route.params?.create]);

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

  function getStatusTone(status: TaskOccurrence['status']) {
    if (status === 'completed') return 'success' as const;
    if (status === 'overdue') return 'danger' as const;
    return 'warning' as const;
  }

  async function handleComplete(occurrenceId: string) {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    try {
      await taskService.completeOccurrence(occurrenceId, user!.uid);
      // Concluiu: fecha os detalhes e a lista já volta atualizada.
      setSelectedOccurrenceId(null);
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

  const [showActions, actionSheet] = useActionSheet();
  const nudge = useNudgeSender();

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

  // Menu "…": o que não é do dia a dia sai da tela principal.
  const moreButton = (
    <IconButton
      icon="more"
      label="Mais opções de tarefas"
      onPress={() =>
        showActions({
          options: [
            { label: 'Histórico do mês', onPress: () => setTab('history') },
            { label: 'Gerenciar tarefas da casa', onPress: () => setTab('all') },
            {
              label: notificationsEnabled ? 'Desativar lembretes' : 'Ativar lembretes',
              onPress: () => {
                if (!togglingNotifications) void handleToggleNotifications();
              },
            },
          ],
        })
      }
    />
  );

  return (
    <Page
      title={tab === 'history' ? 'Histórico' : tab === 'all' ? 'Tarefas da casa' : 'Tarefas'}
      subtitle={
        tab === 'history'
          ? 'O que foi feito em cada mês.'
          : tab === 'all'
            ? 'Edite ou desative as tarefas combinadas.'
            : 'Quem faz o quê, sem precisar perguntar.'
      }
      actions={
        <>
          <IconButton
            icon="plus"
            label="Nova tarefa"
            onPress={() => {
              resetForm();
              setCreating(true);
            }}
          />
          {moreButton}
          <AccountButton />
        </>
      }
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
      {/* Dia a dia: só duas visões. Histórico, gerenciar e lembretes ficam no menu "…". */}
      {tab === 'pending' || tab === 'mine' ? (
        <Segmented
          options={['Da casa', 'Minhas']}
          selected={tab === 'mine' ? 1 : 0}
          onChange={(i) => setTab(i === 1 ? 'mine' : 'pending')}
        />
      ) : (
        <Section>
          <Row tint title="Voltar para as tarefas pendentes" onPress={() => setTab('pending')} />
        </Section>
      )}
      {!notificationsEnabled && (
        <Text style={styles.sub}>
          Os lembretes de tarefas estão desativados. Para ativar, toque em “…” no topo.
        </Text>
      )}
      {permissionDenied && notificationsEnabled && (
        <Text style={styles.sub}>
          As notificações estão desligadas nos ajustes do aparelho. Ative lá para receber os
          lembretes.
        </Text>
      )}

      <ErrorText message={error} />

      {/* Nova tarefa / editar tarefa: folha sobre a tela */}
      <Sheet
        visible={creating}
        title={editingTaskId ? 'Editar tarefa' : 'Nova tarefa'}
        subtitle="Combine a rotina uma vez. A casa acompanha."
        error={error}
        onClose={() => {
          if (!actionBusy) resetForm();
        }}
        action={actionBusy ? 'Salvando…' : editingTaskId ? 'Salvar' : 'Criar'}
        actionDisabled={actionBusy}
        onAction={() => void handleSaveTask()}
      >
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

        <Section header="Repetição">
          {(
            [
              { value: 'daily', label: 'Todo dia' },
              { value: 'weekly', label: 'Toda semana' },
              { value: 'biweekly', label: 'A cada 15 dias' },
              { value: 'monthly', label: 'Todo mês' },
              { value: 'custom', label: 'Personalizada' },
            ] as const
          ).map((opt) => (
            <Row
              key={opt.value}
              title={opt.label}
              accessibilityLabel={`${opt.label}${frequency === opt.value ? ', selecionado' : ''}`}
              trailing={
                frequency === opt.value ? (
                  <DesignIcon name="checkmark" size={20} color={colors.primary} strokeWidth={2.6} />
                ) : undefined
              }
              chevron={false}
              onPress={() => setFrequency(opt.value)}
            />
          ))}
        </Section>
        {frequency === 'custom' && (
          <Field
            label="Repetir a cada quantos dias? (1 a 365)"
            placeholder="Ex: 3"
            value={customDays}
            onChangeText={setCustomDays}
            keyboardType="number-pad"
          />
        )}

        <Section
          header="Rodízio"
          footer="Toque em alguém para incluir ou tirar do rodízio. As setas mudam a ordem da fila."
        >
          {activeMembers.map((m) => {
            const orderIdx = selectedMembers.indexOf(m.userId);
            const isSelected = orderIdx !== -1;
            return (
              <Row
                key={m.userId}
                leading={
                  <DesignIcon
                    name={isSelected ? 'check' : 'circle'}
                    size={26}
                    color={isSelected ? colors.primary : colors.muted}
                  />
                }
                title={`${isSelected ? `${orderIdx + 1}º · ` : ''}${m.displayName}${
                  m.userId === user?.uid ? ' (você)' : ''
                }`}
                accessibilityLabel={`${m.displayName}, ${isSelected ? `${orderIdx + 1}º no rodízio` : 'fora do rodízio'}`}
                trailing={
                  isSelected && selectedMembers.length > 1 ? (
                    <View style={{ flexDirection: 'row' }}>
                      <IconButton
                        icon="up"
                        size={36}
                        label={`Subir ${m.displayName} na ordem`}
                        onPress={() => moveMemberInRotation(m.userId, -1)}
                      />
                      <IconButton
                        icon="down"
                        size={36}
                        label={`Descer ${m.displayName} na ordem`}
                        onPress={() => moveMemberInRotation(m.userId, 1)}
                      />
                    </View>
                  ) : undefined
                }
                chevron={false}
                onPress={() => toggleMemberSelection(m.userId)}
              />
            );
          })}
        </Section>
      </Sheet>

      {/* Detalhes da Ocorrência Selecionada */}
      {/* Detalhes da tarefa: folha sobre a lista, aberta ao tocar numa tarefa */}
      <Sheet
        visible={!!selectedOccurrence && tab !== 'all'}
        title={selectedOccurrence ? getTaskTitle(selectedOccurrence.taskId) : 'Tarefa'}
        error={error}
        onClose={() => setSelectedOccurrenceId(null)}
      >
        {selectedOccurrence &&
          (() => {
            const detailTask = getTaskById(selectedOccurrence.taskId);
            const assignee = members.find((m) => m.userId === selectedOccurrence.assigneeId);
            const canComplete =
              selectedOccurrence.status !== 'completed' &&
              selectedOccurrence.assigneeId === user?.uid;
            return (
              <>
                <Badge
                  text={getStatusLabel(selectedOccurrence.status)}
                  tone={getStatusTone(selectedOccurrence.status)}
                />
                {detailTask && !detailTask.active && (
                  <Text style={styles.sub}>
                    Tarefa desativada. O registro do histórico foi mantido.
                  </Text>
                )}
                <Section>
                  <Row
                    leading={
                      <Avatar
                        id={selectedOccurrence.assigneeId}
                        name={getMemberName(selectedOccurrence.assigneeId)}
                        size={36}
                      />
                    }
                    title={getMemberName(selectedOccurrence.assigneeId)}
                    subtitle="Responsável por esta tarefa"
                  />
                </Section>
                {!!detailTask?.description && (
                  <Section header="O que precisa ser feito">
                    <Row title={detailTask.description} />
                  </Section>
                )}
                <Section
                  footer={
                    detailTask
                      ? `Rodízio: ${detailTask.rotationOrder.map((uid) => getMemberName(uid)).join(' → ')}.`
                      : undefined
                  }
                >
                  <Row title="Prazo" value={formatDate(selectedOccurrence.dueDate)} />
                  {detailTask && (
                    <Row
                      title="Repetição"
                      value={taskService.formatTaskFrequency(
                        detailTask.frequency,
                        detailTask.customIntervalDays,
                      )}
                    />
                  )}
                  {detailTask?.active && <Row title="Próximo" value={getNextPerson(detailTask)} />}
                  {selectedOccurrence.status === 'completed' && selectedOccurrence.completedAt && (
                    <Row
                      title="Concluída"
                      subtitle={`${formatDateTime(selectedOccurrence.completedAt)} por ${getMemberName(
                        selectedOccurrence.completedBy || selectedOccurrence.assigneeId,
                      )}`}
                    />
                  )}
                </Section>
                {canComplete && (
                  <Button
                    title={actionBusy ? 'Atualizando…' : 'Marcar como concluída'}
                    icon={actionBusy ? undefined : 'checkmark'}
                    disabled={actionBusy}
                    onPress={() => void handleComplete(selectedOccurrence.id)}
                  />
                )}
                {/* Tarefa de outra pessoa ainda pendente: dá para lembrar com discrição. */}
                {assignee &&
                  selectedOccurrence.status !== 'completed' &&
                  selectedOccurrence.assigneeId !== user?.uid &&
                  (nudge.wasSent(selectedOccurrence.id, assignee.userId) ? (
                    <Button
                      title="Lembrete enviado"
                      icon="checkmark"
                      secondary
                      disabled
                      onPress={() => {}}
                    />
                  ) : (
                    <Button
                      title={`Lembrar ${assignee.displayName.split(' ')[0]}`}
                      icon="bell"
                      secondary
                      onPress={() =>
                        nudge.ask(
                          {
                            kind: 'task',
                            refId: selectedOccurrence.id,
                            title: getTaskTitle(selectedOccurrence.taskId),
                          },
                          assignee,
                        )
                      }
                    />
                  ))}
              </>
            );
          })()}
      </Sheet>

      {/* Conteúdo da Aba selecionada */}
      {busy ? (
        <Busy />
      ) : tab === 'all' ? (
        <>
          {tasks.length === 0 ? (
            <EmptyState
              illustration="tarefas"
              title="Nenhuma tarefa ainda"
              message="Combine a rotina uma vez: o aplicativo avisa quem é a vez de cada um."
            />
          ) : (
            <Section header="Tarefas da casa" footer="Toque numa tarefa para editar ou desativar.">
              {tasks.map((task) => (
                <Row
                  key={task.id}
                  icon="repeat"
                  title={task.title}
                  subtitle={`${taskService.formatTaskFrequency(
                    task.frequency,
                    task.customIntervalDays,
                  )} · ${task.rotationOrder.map((uid) => getMemberName(uid)).join(' → ')} · próximo: ${getNextPerson(task)}`}
                  menu
                  accessibilityLabel={`${task.title}. Abrir ações`}
                  onPress={() =>
                    showActions({
                      title: task.title,
                      message: task.description || undefined,
                      options: [
                        { label: 'Editar tarefa', onPress: () => startEditTask(task) },
                        {
                          label: 'Desativar tarefa',
                          destructive: true,
                          onPress: () => {
                            setError(null);
                            Alert.alert(
                              `Desativar “${task.title}”?`,
                              'Ela sai das tarefas ativas e não gera novas escalas. O histórico continua salvo.',
                              [
                                { text: 'Cancelar', style: 'cancel' },
                                {
                                  text: 'Desativar',
                                  style: 'destructive',
                                  onPress: () => void handleDeactivateTask(task.id),
                                },
                              ],
                            );
                          },
                        },
                      ],
                    })
                  }
                />
              ))}
            </Section>
          )}
        </>
      ) : (
        <>
          {tab === 'history' && (
            <>
              <MonthSwitcher
                label={formatCompetence(month)}
                onPrevious={() => shiftMonth(-1)}
                onNext={() => shiftMonth(1)}
              />
              <View
                style={[styles.row, { justifyContent: 'flex-start', flexWrap: 'wrap', gap: 8 }]}
              >
                <Badge
                  tone="success"
                  text={`Concluídas: ${monthOccurrences.filter((o) => o.status === 'completed').length}`}
                />
                <Badge
                  tone="warning"
                  text={`Pendentes: ${monthOccurrences.filter((o) => o.status === 'pending').length}`}
                />
                <Badge
                  tone="danger"
                  text={`Atrasadas: ${monthOccurrences.filter((o) => o.status === 'overdue').length}`}
                />
              </View>
            </>
          )}

          {displayedOccurrences.length === 0 ? (
            <EmptyState
              illustration="tarefas"
              title={tab === 'history' ? 'Nada registrado neste mês' : 'Tudo em dia por aqui'}
              message={
                tab === 'mine'
                  ? 'Você não tem tarefas pendentes. Quando for sua vez, ela aparece aqui.'
                  : tab === 'history'
                    ? 'As tarefas concluídas neste mês aparecem aqui.'
                    : 'Nenhuma tarefa pendente na casa no momento.'
              }
            />
          ) : (
            <Section
              header={
                tab === 'mine'
                  ? 'Suas tarefas pendentes'
                  : tab === 'history'
                    ? `Tarefas de ${formatCompetence(month)}`
                    : 'Escala atual da casa'
              }
            >
              {displayedOccurrences.map((occ) => {
                const isMine = occ.assigneeId === user?.uid;
                const isCompleted = occ.status === 'completed';
                return (
                  <Row
                    key={occ.id}
                    leading={
                      <Avatar id={occ.assigneeId} name={getMemberName(occ.assigneeId)} size={36} />
                    }
                    title={getTaskTitle(occ.taskId)}
                    subtitle={`${isMine ? 'Você' : getMemberName(occ.assigneeId)} · ${
                      isCompleted && occ.completedAt
                        ? `concluída ${formatDateTime(occ.completedAt)}`
                        : `até ${formatDate(occ.dueDate)}`
                    }`}
                    trailing={
                      <Badge
                        text={
                          isMine && occ.status === 'pending'
                            ? 'Sua vez'
                            : getStatusLabel(occ.status)
                        }
                        tone={
                          isMine && occ.status === 'pending' ? 'warning' : getStatusTone(occ.status)
                        }
                      />
                    }
                    accessibilityLabel={`${getTaskTitle(occ.taskId)}, ${getStatusLabel(occ.status)}. Ver detalhes`}
                    onPress={() => setSelectedOccurrenceId(occ.id)}
                  />
                );
              })}
            </Section>
          )}
        </>
      )}
      {actionSheet}
    </Page>
  );
}
