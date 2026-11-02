import React, { useCallback, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useSession } from './Session';
import { MainRoutes } from './Finance';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Busy, ErrorText, Field, Page, ThemeSelector, useTheme } from '@/ui/kit';
import { getMemberBalance } from '@/services/expenseService';
import { leaveHouse, updateHouseName, voteDeleteHouse } from '@/services/houseService';
import { getCurrentOccurrences } from '@/services/taskService';
import { getHouseShoppingItems } from '@/services/shoppingService';
import { MemberBalance } from '@/types/expense';
import { TaskOccurrence } from '@/types/task';
import { ShoppingItem } from '@/types/shopping';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function Home({ navigation }: NativeStackScreenProps<MainRoutes, 'Home'>) {
  const { styles, colors } = useTheme();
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

  return (
    <Page
      title={`Oi, ${user?.displayName.split(' ')[0]}.`}
      subtitle="Tudo da sua casa, no seu ritmo."
      onRefresh={async () => {
        await Promise.all([refresh(), fetchHomeData()]);
      }}
    >
      {/* Informações da Casa */}
      <View style={styles.card}>
        <Text style={styles.heading}>{house.name}</Text>
        <Text style={styles.sub}>{members.length} moradores cadastrados</Text>
        <Button
          title="Minha casa, moradores e convite"
          secondary
          onPress={() => navigation.navigate('House')}
        />
      </View>

      {/* Contas da Casa */}
      <Text style={styles.heading}>Contas e Finanças</Text>
      <Text style={styles.sub}>Balanço financeiro atual</Text>
      {balance ? (
        <>
          <View style={styles.card}>
            <Text style={styles.sub}>Você ainda precisa pagar</Text>
            <Text style={styles.amount}>{formatCurrency(balance.remaining)}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.sub}>Falta te pagarem</Text>
            <Text style={styles.amount}>{formatCurrency(balance.totalReceivable || 0)}</Text>
          </View>
        </>
      ) : error ? (
        <>
          <ErrorText message={error} />
          <Button title="Tentar novamente" secondary onPress={() => setRetry((v) => v + 1)} />
        </>
      ) : (
        <Busy />
      )}
      <Button title="Ver despesas e pagamentos" onPress={() => navigation.navigate('Accounts')} />
      <Button title="+ Registrar despesa" secondary onPress={() => navigation.navigate('Form')} />

      {/* Tarefas Domésticas */}
      <Text style={[styles.heading, { marginTop: 12 }]}>Tarefas Domésticas</Text>
      <Text style={styles.sub}>Escalas e rodízio da moradia</Text>
      <View style={styles.card}>
        {nextTask ? (
          <>
            <Text style={[styles.sub, { color: colors.primary, fontWeight: '700' }]}>
              Sua próxima tarefa pendente:
            </Text>
            <Text style={styles.heading}>Prazo: {formatDate(nextTask.dueDate)}</Text>
            <Text style={styles.sub}>
              {myPendingTasks.length > 1
                ? `Você tem ${myPendingTasks.length} tarefas pendentes atribuídas a você.`
                : 'Você tem 1 tarefa sob sua responsabilidade.'}
            </Text>
          </>
        ) : taskOccurrences.length > 0 ? (
          <>
            <Text style={styles.heading}>{taskOccurrences.length} tarefas ativas na casa</Text>
            <Text style={styles.sub}>Você está em dia com as suas obrigações no momento!</Text>
          </>
        ) : (
          <Text style={styles.sub}>Nenhuma tarefa cadastrada no momento.</Text>
        )}
        <Button
          title="Ver escala de tarefas"
          secondary
          onPress={() => navigation.navigate('Tasks')}
        />
      </View>

      {/* Compras Compartilhadas */}
      <Text style={[styles.heading, { marginTop: 12 }]}>Lista de Compras</Text>
      <Text style={styles.sub}>Itens compartilhados em tempo real</Text>
      <View style={styles.card}>
        <Text style={styles.heading}>
          {pendingShoppingCount === 0
            ? 'Despensa abastecida'
            : `${pendingShoppingCount} item(s) a comprar`}
        </Text>
        <Text style={styles.sub}>
          {pendingShoppingCount === 0
            ? 'Todos os itens necessários já foram comprados.'
            : 'Adicione novos itens ou marque o que já foi para o carrinho.'}
        </Text>
        <Button
          title="Ver lista de compras"
          secondary
          onPress={() => navigation.navigate('Shopping')}
        />
      </View>
    </Page>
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
      <View style={styles.card}>
        <Text style={styles.sub}>CÓDIGO DE CONVITE DA CASA</Text>
        <Text style={styles.amount}>{house.inviteCode}</Text>
        <Button
          title="Copiar código de convite"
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
            secondary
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
              secondary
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

      <Text style={styles.heading}>Moradores da Casa</Text>
      <Text style={styles.sub}>Contatos dos integrantes:</Text>
      {members.map((m) => {
        const isMe = m.userId === user?.uid;
        const hasPhone = !!m.phone && m.phone.replace(/\D/g, '').length >= 10;

        return (
          <View key={m.userId} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.heading}>
                {m.displayName}
                {isMe ? ' (você)' : ''}
              </Text>
            </View>

            {hasPhone ? (
              <Text style={styles.sub}>Tel: {m.phone}</Text>
            ) : (
              <Text style={[styles.sub, { fontStyle: 'italic' }]}>
                {isMe ? 'Informe seu telefone abaixo' : 'Telefone não informado'}
              </Text>
            )}

            {!isMe && hasPhone && (
              <Button
                title="Conversar no WhatsApp"
                secondary
                onPress={() => openWhatsApp(m.phone)}
              />
            )}
          </View>
        );
      })}

      <View style={{ marginTop: 16, gap: 12 }}>
        <Text style={styles.heading}>Meus Dados</Text>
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

      <Text style={[styles.heading, { marginTop: 12 }]}>Aparência</Text>
      <Text style={styles.sub}>
        Escolha entre o tema claro, o modo noturno ou seguir o aparelho.
      </Text>
      <ThemeSelector />

      {!confirmLeave ? (
        <Button
          title="Sair da casa"
          secondary
          onPress={() => {
            setError(null);
            setConfirmLeave(true);
          }}
        />
      ) : (
        <View style={[styles.card, { borderColor: colors.danger }]}>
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
            secondary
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
          secondary
          onPress={() => {
            setError(null);
            setConfirmDeleteHouse(true);
          }}
        />
      ) : (
        <View style={[styles.card, { borderColor: colors.danger }]}>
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
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '600',
                    color: agreed ? colors.danger : colors.muted,
                  }}
                >
                  {agreed ? '✓ Concordou' : 'Aguardando'}
                </Text>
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
              secondary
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
        secondary
        onPress={() => void signOut().catch((e) => setError(e.message))}
      />

      {!confirmDelete ? (
        <Button
          title="Excluir minha conta"
          danger
          onPress={() => {
            setError(null);
            setConfirmDelete(true);
          }}
        />
      ) : (
        <View style={[styles.card, { borderColor: colors.danger }]}>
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
            secondary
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
