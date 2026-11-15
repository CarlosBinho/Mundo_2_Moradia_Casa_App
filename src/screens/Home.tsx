import React, { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useSession } from './Session';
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
import { roundedFont } from '@/ui/theme';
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
  const initials = (user?.displayName || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  return (
    <Page
      title={`Oi, ${firstName}`}
      subtitle="Tudo o que precisa da sua atenção."
      actions={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Minha casa, moradores e convite"
          onPress={() => navigation.navigate('House')}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: colors.onPrimary, fontWeight: '600', fontSize: 16 }}>
            {initials}
          </Text>
        </Pressable>
      }
      onRefresh={async () => {
        await Promise.all([refresh(), fetchHomeData()]);
      }}
    >
      {/* Casa */}
      <Section>
        <Row
          icon="house"
          title={house.name}
          subtitle={`${members.length} ${members.length === 1 ? 'morador' : 'moradores'}`}
          onPress={() => navigation.navigate('House')}
        />
      </Section>

      {/* Seu dia na casa */}
      <Section header="Seu dia na casa">
        {nextTask ? (
          <Row
            leading={<IconTile icon="clock" color="#b85410" />}
            title={
              myPendingTasks.length > 1
                ? `Você tem ${myPendingTasks.length} tarefas pendentes`
                : 'Você tem 1 tarefa pendente'
            }
            subtitle={`Próximo prazo: ${formatDate(nextTask.dueDate)}`}
            onPress={() => navigation.navigate('Tasks')}
          />
        ) : (
          <Row
            icon="check"
            iconColor="#1e7f3c"
            title={taskOccurrences.length > 0 ? 'Você está em dia' : 'Nenhuma tarefa cadastrada'}
            subtitle={
              taskOccurrences.length > 0
                ? `${taskOccurrences.length} tarefas ativas na casa`
                : 'Crie a primeira tarefa da casa.'
            }
            onPress={() => navigation.navigate('Tasks')}
          />
        )}
      </Section>

      {/* Resumo financeiro e compras */}
      {balance ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          <SummaryCard
            caption="Falta te pagarem"
            value={formatCurrency(balance.totalReceivable || 0)}
            link="Ver pagamentos"
            onPress={() => navigation.navigate('Accounts')}
          />
          <SummaryCard
            caption="Você precisa pagar"
            value={formatCurrency(balance.remaining)}
            link="Ver contas"
            onPress={() => navigation.navigate('Accounts')}
          />
          <SummaryCard
            caption="Falta comprar"
            value={pendingShoppingCount === 1 ? '1 item' : `${pendingShoppingCount} itens`}
            link="Abrir lista"
            onPress={() => navigation.navigate('Shopping')}
          />
        </View>
      ) : error ? (
        <>
          <ErrorText message={error} />
          <Button title="Tentar novamente" secondary onPress={() => setRetry((v) => v + 1)} />
        </>
      ) : (
        <Busy />
      )}

      {/* Atalhos */}
      <Section header="Adicionar à casa">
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
            onPress={() => navigation.navigate('Tasks')}
          />
          <QuickAction
            icon="cart"
            color="#b85410"
            label="Item de compra"
            onPress={() => navigation.navigate('Shopping')}
          />
        </View>
      </Section>
    </Page>
  );
}

function SummaryCard({
  caption,
  value,
  link,
  onPress,
}: {
  caption: string;
  value: string;
  link: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: 150,
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        gap: 2,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ fontSize: 13, color: colors.muted }}>{caption}</Text>
      <Text
        style={{
          ...roundedFont,
          fontSize: 26,
          fontWeight: '700',
          color: colors.ink,
          fontVariant: ['tabular-nums'],
        }}
      >
        {value}
      </Text>
      <Text style={{ fontSize: 13, fontWeight: '500', color: colors.primary, marginTop: 4 }}>
        {link} ›
      </Text>
    </Pressable>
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
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [confirmDeleteHouse, setConfirmDeleteHouse] = useState(false);
  const [votingDeleteHouse, setVotingDeleteHouse] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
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
      setConfirmDeleteHouse(false);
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
        <Button
          title="Copiar código de convite"
          icon="copy"
          secondary
          onPress={() =>
            void Clipboard.setStringAsync(house.inviteCode)
              .then(() => setNotice('Código copiado para a área de transferência.'))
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
          const initials = m.displayName
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase())
            .join('');
          return (
            <Row
              key={m.userId}
              leading={
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: colors.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontWeight: '600', color: colors.ink }}>{initials}</Text>
                </View>
              }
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

      <Text style={[styles.label, { textTransform: 'uppercase', marginLeft: 16, marginTop: 12 }]}>
        Aparência
      </Text>
      <Text style={styles.sub}>
        Escolha entre o tema claro, o modo noturno ou seguir o aparelho.
      </Text>
      <ThemeSelector />

      {!confirmLeave ? (
        <Button
          title="Sair da casa"
          plain
          onPress={() => {
            setError(null);
            setConfirmLeave(true);
          }}
        />
      ) : (
        <View style={styles.card}>
          <Text style={styles.heading}>Sair de {house.name}?</Text>
          {hasPendingFinancials ? (
            <>
              <Text style={styles.error}>
                Não é possível sair da casa enquanto você tiver pendências financeiras abertas:
              </Text>
              {balance!.remaining > 0 && (
                <Text style={styles.sub}>
                  • Falta você pagar: {formatCurrency(balance!.remaining)}
                </Text>
              )}
              {(balance!.totalReceivable || 0) > 0 && (
                <Text style={styles.sub}>
                  • Falta te pagarem: {formatCurrency(balance!.totalReceivable || 0)}
                </Text>
              )}
              <Button
                title="Ver despesas e pagamentos"
                onPress={() => navigation.navigate('Accounts')}
              />
            </>
          ) : (
            <>
              <Text style={styles.sub}>
                A casa e os registros existentes continuarão salvos para os demais moradores, e sua
                conta permanecerá ativa para entrar em outra casa ou criar uma nova.
              </Text>
              <Button
                title={leaving ? 'Saindo da casa...' : 'Sim, sair da casa'}
                danger
                disabled={leaving}
                onPress={() => void handleLeaveHouse()}
              />
            </>
          )}
          <Button
            title="Cancelar"
            plain
            disabled={leaving}
            onPress={() => {
              setConfirmLeave(false);
              setError(null);
            }}
          />
        </View>
      )}

      {approvals.length === 0 && !confirmDeleteHouse ? (
        <Button
          title="Excluir casa"
          plain
          danger
          onPress={() => {
            setError(null);
            setConfirmDeleteHouse(true);
          }}
        />
      ) : (
        <View style={styles.card}>
          <Text style={styles.heading}>
            {approvals.length > 0
              ? `Exclusão da casa (${approvals.length}/${activeMembers.length} concordaram)`
              : `Excluir ${house.name}?`}
          </Text>
          <Text style={styles.sub}>
            A exclusão é definitiva e só acontece quando todos os integrantes com contas ativas
            concordam.
          </Text>
          {activeMembers.map((m) => {
            const agreed = approvals.includes(m.userId);
            return (
              <View key={m.userId} style={styles.row}>
                <Text style={styles.sub}>
                  {m.displayName}
                  {m.userId === user?.uid ? ' (você)' : ''}
                </Text>
                <Badge
                  text={agreed ? 'Concordou' : 'Aguardando'}
                  tone={agreed ? 'danger' : 'neutral'}
                />
              </View>
            );
          })}
          {!iApproved || remainingCount === 0 ? (
            <Button
              title={
                votingDeleteHouse
                  ? 'Processando...'
                  : remainingCount <= 1
                    ? 'Concordar e excluir casa'
                    : 'Concordar com a exclusão da casa'
              }
              danger
              disabled={votingDeleteHouse}
              onPress={() => void handleVoteDeleteHouse(true)}
            />
          ) : (
            <Button
              title={votingDeleteHouse ? 'Atualizando...' : 'Retirar minha concordância'}
              secondary
              disabled={votingDeleteHouse}
              onPress={() => void handleVoteDeleteHouse(false)}
            />
          )}
          {approvals.length === 0 && (
            <Button
              title="Cancelar"
              plain
              disabled={votingDeleteHouse}
              onPress={() => {
                setConfirmDeleteHouse(false);
                setError(null);
              }}
            />
          )}
        </View>
      )}

      <Button
        title="Sair da conta"
        plain
        onPress={() => void signOut().catch((e) => setError(e.message))}
      />

      {!confirmDelete ? (
        <Button
          title="Excluir minha conta"
          plain
          danger
          onPress={() => {
            setError(null);
            setConfirmDelete(true);
          }}
        />
      ) : (
        <View style={styles.card}>
          <Text style={styles.heading}>Excluir sua conta?</Text>
          {hasPendingFinancials ? (
            <>
              <Text style={styles.error}>
                Não é possível excluir sua conta enquanto você tiver pendências financeiras abertas
                na casa:
              </Text>
              {balance!.remaining > 0 && (
                <Text style={styles.sub}>
                  • Falta você pagar: {formatCurrency(balance!.remaining)}
                </Text>
              )}
              {(balance!.totalReceivable || 0) > 0 && (
                <Text style={styles.sub}>
                  • Falta te pagarem: {formatCurrency(balance!.totalReceivable || 0)}
                </Text>
              )}
              <Button
                title="Ver despesas e pagamentos"
                onPress={() => navigation.navigate('Accounts')}
              />
            </>
          ) : (
            <>
              <Text style={styles.sub}>
                Esta ação é permanente e não poderá ser desfeita. Seu acesso ao aplicativo e seu
                contato serão removidos.
              </Text>
              {needsPassword && (
                <Field
                  label="Confirme sua senha"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                />
              )}
              <Button
                title={deleting ? 'Excluindo conta...' : 'Sim, excluir minha conta'}
                danger
                disabled={deleting}
                onPress={() => void handleDeleteAccount()}
              />
            </>
          )}
          <Button
            title="Cancelar"
            plain
            disabled={deleting}
            onPress={() => {
              setConfirmDelete(false);
              setNeedsPassword(false);
              setPassword('');
              setError(null);
            }}
          />
        </View>
      )}
    </Page>
  );
}
