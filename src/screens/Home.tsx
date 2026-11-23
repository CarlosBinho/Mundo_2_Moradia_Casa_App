import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Platform, Pressable, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useSession } from './Session';
import { useNudges } from './Nudges';
import { describeNudge, markNudgeSeen } from '@/services/nudgeService';
import { MainRoutes } from './Finance';
import { useAuth } from '@/contexts/AuthContext';
import {
  Badge,
  Button,
  Busy,
  ErrorText,
  Field,
  IconTile,
  Page,
  Row,
  Section,
  ThemeSelector,
  useTheme,
} from '@/ui/kit';
import { DesignIcon, IconName } from '@/ui/DesignIcon';
import { Avatar } from '@/ui/Avatar';
import { getMemberBalance } from '@/services/expenseService';
import { leaveHouse, updateHouseName, voteDeleteHouse } from '@/services/houseService';
import { getCurrentOccurrences } from '@/services/taskService';
import { getHouseShoppingItems } from '@/services/shoppingService';
import { MemberBalance } from '@/types/expense';
import { TaskOccurrence } from '@/types/task';
import { ShoppingItem } from '@/types/shopping';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function Home({ navigation }: NativeStackScreenProps<MainRoutes, 'Home'>) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { house, members, refresh } = useSession();
  const nudges = useNudges();

  const [balance, setBalance] = useState<MemberBalance | null>(null);
  const [taskOccurrences, setTaskOccurrences] = useState<TaskOccurrence[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  const fetchHomeData = useCallback(async () => {
    setError(null);
    const [resBalance, resOccs, resItems] = await Promise.allSettled([
      getMemberBalance(house.id, user!.uid, ''),
      getCurrentOccurrences(house.id, user!.uid),
      getHouseShoppingItems(house.id, user!.uid),
    ]);
    if (resBalance.status === 'fulfilled') {
      setBalance(resBalance.value);
    } else {
      setError((resBalance.reason as Error)?.message || 'Erro ao carregar saldo');
    }
    if (resOccs.status === 'fulfilled') {
      setTaskOccurrences(resOccs.value);
    }
    if (resItems.status === 'fulfilled') {
      setShoppingItems(resItems.value);
    }
  }, [house.id, user]);

  useFocusEffect(
    useCallback(() => {
      void retry;
      let live = true;
      setError(null);

      Promise.allSettled([
        getMemberBalance(house.id, user!.uid, ''),
        getCurrentOccurrences(house.id, user!.uid),
        getHouseShoppingItems(house.id, user!.uid),
      ]).then(([resBalance, resOccs, resItems]) => {
        if (!live) return;
        if (resBalance.status === 'fulfilled') {
          setBalance(resBalance.value);
        } else {
          setError((resBalance.reason as Error)?.message || 'Erro ao carregar saldo');
        }
        if (resOccs.status === 'fulfilled') {
          setTaskOccurrences(resOccs.value);
        }
        if (resItems.status === 'fulfilled') {
          setShoppingItems(resItems.value);
        }
      });

      return () => {
        live = false;
      };
    }, [house.id, user, retry]),
  );

  const pendingShoppingCount = shoppingItems.filter((i) => i.status === 'pending').length;
  const myPendingTasks = taskOccurrences.filter((occ) => occ.assigneeId === user?.uid);
  const nextTask = myPendingTasks[0];

  const firstName = user?.displayName.split(' ')[0];
  return (
    <Page
      title={`Oi, ${firstName}`}
      subtitle={`${house.name} · o que precisa da sua atenção.`}
      actions={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Minha casa, moradores e convite"
          onPress={() => navigation.navigate('House')}
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
        >
          <Avatar id={user?.uid ?? ''} name={user?.displayName ?? 'Você'} size={44} />
        </Pressable>
      }
      onRefresh={async () => {
        await Promise.all([refresh(), fetchHomeData()]);
      }}
    >
      {/* Lembretes que outros moradores enviaram: tocar abre o assunto e marca como visto. */}
      {nudges.length > 0 && (
        <Section header="Lembretes para você">
          {nudges.map((n) => {
            const sender = members.find((m) => m.userId === n.fromUserId)?.displayName;
            const text = describeNudge(n, sender?.split(' ')[0]);
            return (
              <Row
                key={n.id}
                leading={<IconTile icon="bell" color="#c8102e" />}
                title={text.title}
                subtitle={text.body}
                onPress={() => {
                  void markNudgeSeen(n.id).catch(() => {});
                  if (n.kind === 'expense') navigation.navigate('Detail', { expenseId: n.refId });
                  else if (n.kind === 'task')
                    navigation.navigate('Tasks', { highlightOccurrenceId: n.refId });
                  else navigation.navigate('Shopping');
                }}
              />
            );
          })}
        </Section>
      )}

      {/* Só o que pede atenção agora; o que está em dia não ocupa espaço. */}
      {balance ? (
        <Section header="Para hoje">
          {nextTask ? (
            <Row
              leading={<IconTile icon="clock" color="#b85410" />}
              title={
                myPendingTasks.length > 1
                  ? `${myPendingTasks.length} tarefas suas pendentes`
                  : '1 tarefa sua pendente'
              }
              subtitle={`Próximo prazo: ${formatDate(nextTask.dueDate)}`}
              onPress={() => navigation.navigate('Tasks')}
            />
          ) : null}
          {balance.remaining > 0 ? (
            <Row
              icon="wallet"
              title="Você precisa pagar"
              value={formatCurrency(balance.remaining)}
              onPress={() => navigation.navigate('Accounts')}
            />
          ) : null}
          {(balance.totalReceivable || 0) > 0 ? (
            <Row
              icon="wallet"
              iconColor="#1e7f3c"
              title="Falta te pagarem"
              value={formatCurrency(balance.totalReceivable || 0)}
              onPress={() => navigation.navigate('Accounts')}
            />
          ) : null}
          {pendingShoppingCount > 0 ? (
            <Row
              leading={<IconTile icon="cart" color="#b85410" />}
              title="Falta comprar"
              value={pendingShoppingCount === 1 ? '1 item' : `${pendingShoppingCount} itens`}
              onPress={() => navigation.navigate('Shopping')}
            />
          ) : null}
          {!nextTask &&
          balance.remaining <= 0 &&
          (balance.totalReceivable || 0) <= 0 &&
          pendingShoppingCount === 0 ? (
            <Row
              icon="check"
              iconColor="#1e7f3c"
              title="Tudo em dia"
              subtitle="Nenhuma tarefa, conta ou compra pendente para você."
            />
          ) : null}
        </Section>
      ) : error ? (
        <>
          <ErrorText message={error} />
          <Button title="Tentar novamente" secondary onPress={() => setRetry((v) => v + 1)} />
        </>
      ) : (
        <Busy />
      )}

      {/* Atalhos */}
      <Section header="Adicionar">
        <View style={{ flexDirection: 'row' }}>
          <QuickAction
            icon="wallet"
            color={colors.primary}
            label="Despesa"
            onPress={() => navigation.navigate('Form')}
          />
          <QuickAction
            icon="check"
            color="#1e7f3c"
            label="Tarefa"
            onPress={() => navigation.navigate('Tasks', { create: Date.now() })}
          />
          <QuickAction
            icon="cart"
            color="#b85410"
            label="Item de compra"
            onPress={() => navigation.navigate('Shopping', { create: Date.now() })}
          />
        </View>
      </Section>
    </Page>
  );
}

function QuickAction({
  icon,
  color,
  label,
  onPress,
}: {
  icon: IconName;
  color: string;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        alignItems: 'center',
        gap: 8,
        paddingVertical: 14,
        paddingHorizontal: 4,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <IconTile icon={icon} color={color} size={44} />
      <Text style={{ fontSize: 13, fontWeight: '500', color: colors.ink, textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function HouseScreen({ navigation }: NativeStackScreenProps<MainRoutes, 'House'>) {
  const { styles, colors } = useTheme();
  const { house, members, refresh } = useSession();
  const { user, signOut, updateProfile, deleteAccount } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [houseName, setHouseName] = useState(house.name);
  const [editingHouseName, setEditingHouseName] = useState(false);
  const [savingHouseName, setSavingHouseName] = useState(false);
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [votingDeleteHouse, setVotingDeleteHouse] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [balance, setBalance] = useState<MemberBalance | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      let live = true;
      getMemberBalance(house.id, user.uid, '')
        .then((b) => {
          if (live) setBalance(b);
        })
        .catch(() => {});
      return () => {
        live = false;
      };
    }, [house.id, user]),
  );

  const hasPendingFinancials =
    !!balance && (balance.remaining > 0 || (balance.totalReceivable || 0) > 0);

  async function save() {
    if (busy) return;
    if (!displayName.trim() || displayName.trim().length > 80) {
      setError('Informe seu nome (até 80 caracteres).');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice('');
    try {
      await updateProfile({ displayName: displayName.trim(), phone: phone || null });
      await refresh();
      setNotice('Seus dados foram atualizados com sucesso.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveHouseName() {
    if (savingHouseName || !user) return;
    if (!houseName.trim() || houseName.trim().length > 50) {
      setError('Informe o nome da casa (até 50 caracteres).');
      return;
    }
    setSavingHouseName(true);
    setError(null);
    setNotice('');
    try {
      await updateHouseName(house.id, houseName.trim(), user.uid);
      setEditingHouseName(false);
      await refresh();
      setNotice('Nome da casa atualizado com sucesso.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingHouseName(false);
    }
  }

  /** Pendências financeiras impedem sair da casa ou excluir a conta: explica e leva às contas. */
  function blockedByPendencies(title: string) {
    const lines = [
      balance && balance.remaining > 0
        ? `Falta você pagar ${formatCurrency(balance.remaining)}.`
        : null,
      balance && (balance.totalReceivable || 0) > 0
        ? `Falta te pagarem ${formatCurrency(balance.totalReceivable || 0)}.`
        : null,
    ].filter(Boolean);
    Alert.alert(title, `Acerte as pendências da casa antes. ${lines.join(' ')}`, [
      { text: 'Agora não', style: 'cancel' },
      { text: 'Ver contas', onPress: () => navigation.navigate('Accounts') },
    ]);
  }

  async function handleLeaveHouse() {
    if (leaving || !user) return;
    setLeaving(true);
    setError(null);
    try {
      await leaveHouse(house.id, user.uid);
      await refresh();
    } catch (e) {
      setError((e as Error).message || 'Não foi possível sair da casa.');
      setLeaving(false);
    }
  }

  async function handleVoteDeleteHouse(approve: boolean) {
    if (votingDeleteHouse || !user) return;
    setVotingDeleteHouse(true);
    setError(null);
    setNotice('');
    try {
      const res = await voteDeleteHouse(house.id, user.uid, approve);
      await refresh();
      if (!res.deleted) {
        setNotice(
          approve
            ? 'Sua concordância foi registrada. A casa será excluída quando todos os moradores ativos concordarem.'
            : 'Sua concordância para excluir a casa foi retirada.',
        );
      }
    } catch (e) {
      setError((e as Error).message || 'Não foi possível registrar sua decisão.');
    } finally {
      setVotingDeleteHouse(false);
    }
  }

  const activeMembers = members.filter(
    (m) => m.activeAccount !== false && m.displayName !== 'Conta excluída',
  );
  const approvals = (house.deleteApprovals || []).filter((uid) =>
    activeMembers.some((m) => m.userId === uid),
  );
  const iApproved = !!user && approvals.includes(user.uid);
  const remainingCount = activeMembers.filter((m) => !approvals.includes(m.userId)).length;

  async function handleDeleteAccount() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteAccount(needsPassword ? password : undefined);
    } catch (e) {
      const err = e as { code?: string; message?: string };
      if (err.code === 'auth/requires-recent-login') {
        setNeedsPassword(true);
      }
      setError(err.message || 'Não foi possível excluir a conta.');
    } finally {
      setDeleting(false);
    }
  }

  function openWhatsApp(rawPhone: string | null | undefined) {
    if (!rawPhone) return;
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 10) return;
    const fullNumber = digits.length <= 11 ? `55${digits}` : digits;
    const url = `https://wa.me/${fullNumber}`;
    Linking.openURL(url).catch(() => {
      setError('Não foi possível abrir o WhatsApp neste dispositivo.');
    });
  }

  return (
    <Page
      title={house.name}
      back={() => navigation.goBack()}
      onRefresh={async () => {
        await refresh();
        if (user) {
          const b = await getMemberBalance(house.id, user.uid, '').catch(() => null);
          if (b) setBalance(b);
        }
      }}
    >
      <View style={[styles.card, { alignItems: 'stretch', padding: 20 }]}>
        <Text style={[styles.sub, { textAlign: 'center', fontSize: 13, letterSpacing: 0.4 }]}>
          CÓDIGO DE CONVITE DA CASA
        </Text>
        <Text
          selectable
          style={[
            styles.amount,
            {
              textAlign: 'center',
              color: colors.primary,
              letterSpacing: 6,
              fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
            },
          ]}
        >
          {house.inviteCode}
        </Text>
        {/* O próprio botão confirma a cópia, sem aviso flutuante (padrão iOS). */}
        <Button
          title={copied ? 'Código copiado' : 'Copiar código de convite'}
          icon={copied ? 'checkmark' : 'copy'}
          secondary
          onPress={() =>
            void Clipboard.setStringAsync(house.inviteCode)
              .then(() => {
                setCopied(true);
                if (copiedTimer.current) clearTimeout(copiedTimer.current);
                copiedTimer.current = setTimeout(() => setCopied(false), 2500);
              })
              .catch(() => setError('Não foi possível copiar o código.'))
          }
        />
        {!editingHouseName ? (
          <Button
            title="Editar nome da casa"
            icon="pencil"
            plain
            onPress={() => {
              setHouseName(house.name);
              setError(null);
              setEditingHouseName(true);
            }}
          />
        ) : (
          <View style={{ gap: 8, marginTop: 4 }}>
            <Field
              label="Nome da casa"
              value={houseName}
              maxLength={50}
              onChangeText={setHouseName}
            />
            <Button
              title={savingHouseName ? 'Salvando...' : 'Salvar nome da casa'}
              disabled={savingHouseName}
              onPress={() => void handleSaveHouseName()}
            />
            <Button
              title="Cancelar"
              plain
              disabled={savingHouseName}
              onPress={() => {
                setEditingHouseName(false);
                setHouseName(house.name);
                setError(null);
              }}
            />
          </View>
        )}
      </View>

      <Section header="Quem mora aqui">
        {members.map((m) => {
          const isMe = m.userId === user?.uid;
          const hasPhone = !!m.phone && m.phone.replace(/\D/g, '').length >= 10;
          return (
            <Row
              key={m.userId}
              leading={<Avatar id={m.userId} name={m.displayName} size={36} />}
              title={`${m.displayName}${isMe ? ' (você)' : ''}`}
              subtitle={
                hasPhone
                  ? `Tel: ${m.phone}`
                  : isMe
                    ? 'Informe seu telefone abaixo'
                    : 'Telefone não informado'
              }
              accessibilityLabel={
                !isMe && hasPhone ? `Conversar com ${m.displayName} no WhatsApp` : undefined
              }
              trailing={
                !isMe && hasPhone ? (
                  <DesignIcon name="message" color="#1e7f3c" size={22} />
                ) : undefined
              }
              onPress={!isMe && hasPhone ? () => openWhatsApp(m.phone) : undefined}
            />
          );
        })}
      </Section>

      <View style={{ marginTop: 16, gap: 12 }}>
        <Text style={[styles.label, { textTransform: 'uppercase', marginLeft: 16 }]}>
          Meus dados
        </Text>
        <Field
          label="Seu nome"
          placeholder="Como os moradores verão você"
          value={displayName}
          maxLength={80}
          onChangeText={setDisplayName}
        />
        <Field
          label="Seu telefone com DDD (somente números)"
          placeholder="Ex: 81987654321"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
        />
        <Button
          title={busy ? 'Salvando dados...' : 'Salvar meus dados'}
          disabled={busy}
          onPress={() => void save()}
        />
      </View>

      {!!notice && <Text style={[styles.sub, { color: colors.success }]}>{notice}</Text>}
      <ErrorText message={error} />

      <Section
        header="Aparência"
        footer="Escolha entre o tema claro, o escuro ou seguir o aparelho."
      >
        <View style={{ padding: 12 }}>
          <ThemeSelector />
        </View>
      </Section>

      {/* Ações da casa e da conta em listas agrupadas, como nos Ajustes do sistema. */}
      <Section
        header="Casa"
        footer={
          approvals.length === 0
            ? 'Excluir a casa só acontece quando todos os moradores com conta ativa concordarem.'
            : undefined
        }
      >
        <Row
          title={leaving ? 'Saindo da casa…' : 'Sair da casa'}
          destructive
          onPress={
            leaving
              ? undefined
              : () => {
                  setError(null);
                  if (hasPendingFinancials) {
                    blockedByPendencies('Você ainda não pode sair da casa');
                    return;
                  }
                  Alert.alert(
                    `Sair de ${house.name}?`,
                    'A casa e os registros continuam salvos para os outros moradores. Sua conta continua ativa para entrar em outra casa ou criar uma nova.',
                    [
                      { text: 'Cancelar', style: 'cancel' },
                      {
                        text: 'Sair',
                        style: 'destructive',
                        onPress: () => void handleLeaveHouse(),
                      },
                    ],
                  );
                }
          }
        />
        {approvals.length === 0 && (
          <Row
            title="Excluir casa"
            destructive
            onPress={
              votingDeleteHouse
                ? undefined
                : () => {
                    setError(null);
                    Alert.alert(
                      `Excluir ${house.name}?`,
                      'A exclusão é definitiva e só acontece quando todos os moradores com conta ativa concordarem. Seu voto fica registrado.',
                      [
                        { text: 'Cancelar', style: 'cancel' },
                        {
                          text: 'Concordar',
                          style: 'destructive',
                          onPress: () => void handleVoteDeleteHouse(true),
                        },
                      ],
                    );
                  }
            }
          />
        )}
      </Section>

      {approvals.length > 0 && (
        <Section
          header={`Exclusão da casa · ${approvals.length} de ${activeMembers.length} concordaram`}
          footer="A casa só é excluída quando todos os moradores com conta ativa concordarem."
        >
          {activeMembers.map((m) => {
            const agreed = approvals.includes(m.userId);
            return (
              <Row
                key={m.userId}
                leading={<Avatar id={m.userId} name={m.displayName} size={32} />}
                title={`${m.displayName}${m.userId === user?.uid ? ' (você)' : ''}`}
                trailing={
                  <Badge
                    text={agreed ? 'Concordou' : 'Aguardando'}
                    tone={agreed ? 'danger' : 'neutral'}
                  />
                }
              />
            );
          })}
          {!iApproved || remainingCount === 0 ? (
            <Row
              title={
                votingDeleteHouse
                  ? 'Processando…'
                  : remainingCount <= 1
                    ? 'Concordar e excluir a casa'
                    : 'Concordar com a exclusão'
              }
              destructive
              onPress={votingDeleteHouse ? undefined : () => void handleVoteDeleteHouse(true)}
            />
          ) : (
            <Row
              title={votingDeleteHouse ? 'Atualizando…' : 'Retirar minha concordância'}
              tint
              onPress={votingDeleteHouse ? undefined : () => void handleVoteDeleteHouse(false)}
            />
          )}
        </Section>
      )}

      <Section header="Conta">
        <Row
          title="Sair da conta"
          chevron={false}
          onPress={() => void signOut().catch((e) => setError(e.message))}
        />
        {!needsPassword && (
          <Row
            title={deleting ? 'Excluindo conta…' : 'Excluir minha conta'}
            destructive
            onPress={
              deleting
                ? undefined
                : () => {
                    setError(null);
                    if (hasPendingFinancials) {
                      blockedByPendencies('Você ainda não pode excluir sua conta');
                      return;
                    }
                    Alert.alert(
                      'Excluir sua conta?',
                      'Esta ação é permanente. Seu acesso ao aplicativo e seu contato serão removidos.',
                      [
                        { text: 'Cancelar', style: 'cancel' },
                        {
                          text: 'Excluir conta',
                          style: 'destructive',
                          onPress: () => void handleDeleteAccount(),
                        },
                      ],
                    );
                  }
            }
          />
        )}
      </Section>

      {needsPassword && (
        // Por segurança, o sistema pode pedir a senha de novo antes de excluir.
        <Section
          header="Confirme para excluir a conta"
          footer="Por segurança, digite sua senha novamente."
        >
          <View style={{ padding: 16, gap: 12 }}>
            <Field
              label="Senha"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
            />
            <Button
              title={deleting ? 'Excluindo conta…' : 'Excluir minha conta'}
              danger
              disabled={deleting || !password}
              onPress={() => void handleDeleteAccount()}
            />
            <Button
              title="Cancelar"
              plain
              disabled={deleting}
              onPress={() => {
                setNeedsPassword(false);
                setPassword('');
                setError(null);
              }}
            />
          </View>
        </Section>
      )}
    </Page>
  );
}
