import React, { useCallback, useRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { showAlert } from '@/ui/alert';
import { useFocusEffect, usePreventRemove } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '@/contexts/AuthContext';
import { useSession } from './Session';
import { useNudgeSender } from './Nudges';
import {
  Badge,
  BarButton,
  Button,
  Busy,
  ErrorText,
  Field,
  MonthSwitcher,
  Page,
  Row,
  Section,
  Segmented,
  Sheet,
  useTheme,
} from '@/ui/kit';
import * as expenses from '@/services/expenseService';
import { Expense } from '@/types/expense';
import { HouseMember } from '@/types/house';
import {
  formatCurrency,
  formatCompetence,
  getCurrentCompetence,
  formatDate,
} from '@/utils/formatters';
import { inputDate, moneyInput, moneyText } from '@/utils/input';
import { calculateEqualSplit, validateSplits } from '@/utils/splitCalculator';
import { newRequestId } from '@/services/api';
import { DesignIcon } from '@/ui/DesignIcon';
import { EmptyState } from '@/ui/EmptyState';
import { AccountButton } from '@/ui/AccountButton';
import { PaidChart } from '@/ui/PaidChart';
import { useActionSheet } from '@/ui/ActionSheet';
export type MainRoutes = {
  Home: undefined;
  Accounts: undefined;
  Detail: { expenseId: string };
  Form: { expenseId?: string; initialTitle?: string } | undefined;
  House: undefined;
  /** create: abre a folha de nova tarefa/novo item (o valor muda a cada pedido). */
  Tasks: { highlightOccurrenceId?: string; create?: number } | undefined;
  Shopping: { create?: number } | undefined;
};
type Props<N extends keyof MainRoutes> = NativeStackScreenProps<MainRoutes, N>;
const activeAccount = (m: HouseMember) =>
  m.activeAccount !== false && m.displayName !== 'Conta excluída';
export function Accounts({ navigation }: Props<'Accounts'>) {
  const { styles } = useTheme();
  const { user } = useAuth();
  const { house, members, refresh } = useSession();
  const [month, setMonth] = useState(getCurrentCompetence()),
    [tab, setTab] = useState<'expenses' | 'pending'>('expenses');
  const [items, setItems] = useState<Expense[]>([]),
    [details, setDetails] = useState<expenses.ExpenseDetail[]>([]),
    [busy, setBusy] = useState(true),
    [error, setError] = useState<string | null>(null),
    [revision, setRevision] = useState(0);
  const fetchAccounts = useCallback(async () => {
    setError(null);
    try {
      const list = await expenses.getExpensesByCompetence(
        house.id,
        tab === 'pending' ? '' : month,
        user!.uid,
      );
      const ds = await Promise.all(list.map((e) => expenses.getExpenseDetail(e.id, user!.uid)));
      setItems(list);
      setDetails(ds);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [house.id, user, month, tab]);
  useFocusEffect(
    useCallback(() => {
      void revision;
      let live = true;
      setBusy(true);
      setError(null);
      setItems([]);
      setDetails([]);
      (async () => {
        try {
          const list = await expenses.getExpensesByCompetence(
            house.id,
            tab === 'pending' ? '' : month,
            user!.uid,
          );
          const ds = await Promise.all(list.map((e) => expenses.getExpenseDetail(e.id, user!.uid)));
          if (live) {
            setItems(list);
            setDetails(ds);
          }
        } catch (e) {
          if (live) setError((e as Error).message);
        } finally {
          if (live) setBusy(false);
        }
      })();
      return () => {
        live = false;
      };
    }, [house.id, user, month, tab, revision]),
  );
  function shift(n: number) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  const total = items.reduce((s, e) => s + e.totalCents, 0);
  const visible = tab === 'expenses' ? details : details.filter((d) => expenses.pending(d) > 0);
  const monthSwitcher = tab === 'expenses' && (
    <MonthSwitcher
      label={formatCompetence(month)}
      onPrevious={() => shift(-1)}
      onNext={() => shift(1)}
    />
  );
  return (
    <Page
      title="Contas"
      subtitle={`${house.name} · sua visão como ${user?.displayName}`}
      add={{
        label: 'Nova despesa',
        onPress: () => navigation.navigate('Form'),
      }}
      actions={<AccountButton />}
      onRefresh={async () => {
        await Promise.all([refresh(), fetchAccounts()]);
      }}
    >
      {/* iOS: mês e depois o controle segmentado. Android: abas logo abaixo do título. */}
      {Platform.OS !== 'android' && monthSwitcher}
      <Segmented
        options={['Despesas da casa', 'Quem falta pagar']}
        selected={tab === 'expenses' ? 0 : 1}
        onChange={(i) => setTab(i === 0 ? 'expenses' : 'pending')}
      />
      {Platform.OS === 'android' && monthSwitcher}
      {busy ? (
        <Busy />
      ) : error ? (
        <>
          <ErrorText message={error} />
          <Button title="Tentar novamente" secondary onPress={() => setRevision((x) => x + 1)} />
        </>
      ) : visible.length === 0 ? (
        tab === 'expenses' ? (
          <EmptyState
            illustration="contas"
            title={`Nenhuma despesa em ${formatCompetence(month).split(' ')[0].toLowerCase()}`}
            message="Quando alguém pagar uma conta da casa, registre aqui para dividir com todo mundo."
          >
            <Button
              title="Registrar despesa"
              icon="plus"
              onPress={() => navigation.navigate('Form')}
            />
          </EmptyState>
        ) : (
          <EmptyState
            illustration="pago"
            title="Tudo pago por aqui"
            message="Ninguém deve nada a ninguém. Quando houver um valor a pagar, ele aparece aqui."
          />
        )
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.sub}>
              {tab === 'expenses' ? 'Total das despesas deste mês' : 'Pendências de todos os meses'}
            </Text>
            <Text style={styles.amount}>
              {formatCurrency(
                tab === 'expenses' ? total : details.reduce((s, d) => s + expenses.pending(d), 0),
              )}
            </Text>
          </View>
          <Section header={tab === 'expenses' ? 'Despesas' : 'Com valores a pagar'}>
            {visible.map((d) => (
              <Row
                key={d.expense.id}
                title={d.expense.title}
                subtitle={`${formatDate(d.expense.date)} · ${
                  expenses.pending(d) > 0
                    ? `${formatCurrency(expenses.pending(d))} ainda a pagar`
                    : 'Nada pendente'
                }`}
                value={formatCurrency(
                  tab === 'expenses' ? d.expense.totalCents : expenses.pending(d),
                )}
                onPress={() => navigation.navigate('Detail', { expenseId: d.expense.id })}
              />
            ))}
          </Section>
          {tab === 'expenses' && (
            <Section header="Quem pagou este mês">
              <PaidChart expenses={items} members={members} currentUserId={user?.uid} />
            </Section>
          )}
        </>
      )}
    </Page>
  );
}
export function Detail({ route, navigation }: Props<'Detail'>) {
  const { styles, colors } = useTheme();
  const nudge = useNudgeSender();
  const { user } = useAuth();
  const { members, refresh } = useSession();
  const [detail, setDetail] = useState<expenses.ExpenseDetail | null>(null),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [version, setVersion] = useState(0),
    [payer, setPayer] = useState<string | null>(null),
    [amount, setAmount] = useState('');
  const request = useRef(newRequestId()),
    lock = useRef(false);
  const name = (id: string | null) =>
    id === null
      ? 'Pagamento direto (fora da casa)'
      : members.find((m) => m.userId === id)?.displayName || 'Morador';
  useFocusEffect(
    useCallback(() => {
      void version;
      let live = true;
      setLoading(true);
      setError(null);
      expenses
        .getExpenseDetail(route.params.expenseId, user!.uid)
        .then((d) => {
          if (live) setDetail(d);
        })
        .catch((e) => {
          if (live) setError(e.message);
        })
        .finally(() => {
          if (live) setLoading(false);
        });
      return () => {
        live = false;
      };
    }, [route.params.expenseId, user, version]),
  );
  async function act(mode: 'delete' | 'pay') {
    if (!detail || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'delete') {
        await expenses.deleteExpense(
          detail.expense.id,
          user!.uid,
          detail.expense.version,
          request.current,
        );
        navigation.navigate('Accounts');
      } else if (payer) {
        await expenses.registerPayment({
          expenseId: detail.expense.id,
          payerId: payer,
          amountCents: moneyInput(amount),
          registeredBy: user!.uid,
          requestId: request.current,
        });
        setPayer(null);
        setVersion((v) => v + 1);
      }
    } catch (e) {
      // A exclusão é confirmada por alerta; a falha também volta como alerta, no mesmo lugar.
      if (mode === 'delete') showAlert('Não foi possível excluir', (e as Error).message);
      else setError((e as Error).message);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  /** Confirmação nativa: alerta do sistema com Cancelar e Excluir (destrutivo). */
  function confirmDelete() {
    if (!detail) return;
    request.current = newRequestId();
    showAlert(
      `Excluir “${detail.expense.title}”?`,
      'Esta despesa deixará de aparecer na lista e nos totais da casa.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir', style: 'destructive', onPress: () => void act('delete') },
      ],
    );
  }
  const isAuthor = !!detail && user?.uid === detail.expense.authorId;
  return (
    <Page
      title={detail ? detail.expense.title : 'Detalhes da despesa'}
      subtitle={
        detail ? `Detalhes do gasto da casa · ${formatDate(detail.expense.date)}` : undefined
      }
      back={() => navigation.goBack()}
      actions={
        isAuthor && !payer ? (
          <BarButton
            title="Editar"
            onPress={() => navigation.navigate('Form', { expenseId: detail!.expense.id })}
          />
        ) : undefined
      }
      onRefresh={async () => {
        setError(null);
        try {
          const [, d] = await Promise.all([
            refresh(),
            expenses.getExpenseDetail(route.params.expenseId, user!.uid),
          ]);
          setDetail(d);
        } catch (e) {
          setError((e as Error).message);
        }
      }}
    >
      {loading ? (
        <Busy />
      ) : !detail ? (
        <Button title="Tentar novamente" onPress={() => setVersion((v) => v + 1)} />
      ) : (
        <>
          <View style={[styles.card, { padding: 20, gap: 2 }]}>
            <Text style={styles.sub}>Total da despesa</Text>
            <Text style={styles.amount}>{formatCurrency(detail.expense.totalCents)}</Text>
            <Text style={[styles.sub, { marginTop: 4 }]}>
              {detail.expense.recipientId
                ? `Quem recebe: ${name(detail.expense.recipientId)}`
                : 'Cada pessoa paga diretamente fora da casa.'}
            </Text>
          </View>
          <>
            <Section header="Quanto ainda falta pagar">
              {detail.splits.flatMap((s) => {
                const left = expenses.pending(detail, s.memberId);
                const canRegister =
                  left > 0 &&
                  (user?.uid === s.memberId || user?.uid === detail.expense.recipientId);
                // Quem ainda deve pode ser lembrado por qualquer outro morador.
                const debtor = members.find((m) => m.userId === s.memberId);
                const canNudge = left > 0 && !!debtor && s.memberId !== user?.uid;
                const nudged = canNudge && nudge.wasSent(detail.expense.id, s.memberId);
                const rows = [
                  <Row
                    key={s.memberId}
                    chevron={false}
                    trailing={
                      nudged ? (
                        <Badge text="Lembrado" tone="neutral" />
                      ) : canNudge ? (
                        <DesignIcon name="bell" size={20} color={colors.primary} />
                      ) : undefined
                    }
                    accessibilityLabel={
                      canNudge
                        ? `${name(s.memberId)}, falta pagar ${formatCurrency(left)}. Enviar lembrete`
                        : undefined
                    }
                    onPress={
                      canNudge && !nudged
                        ? () =>
                            nudge.ask(
                              {
                                kind: 'expense',
                                refId: detail.expense.id,
                                title: detail.expense.title,
                              },
                              debtor!,
                            )
                        : undefined
                    }
                    title={name(s.memberId)}
                    subtitle={
                      left
                        ? `Pagar ${detail.expense.recipientId ? 'para ' + name(detail.expense.recipientId) : 'diretamente fora da casa'}`
                        : 'Nada pendente'
                    }
                    value={formatCurrency(left)}
                  />,
                ];
                if (canRegister)
                  rows.push(
                    <Row
                      key={`${s.memberId}-pay`}
                      tint
                      title={
                        user?.uid === s.memberId
                          ? 'Registrar meu pagamento'
                          : `Registrar pagamento de ${name(s.memberId)}`
                      }
                      onPress={() => {
                        setPayer(s.memberId);
                        setAmount(moneyText(left));
                        request.current = newRequestId();
                      }}
                    />,
                  );
                return rows;
              })}
            </Section>
            <Section
              header="Pagamentos registrados"
              footer={
                detail.payments.length ? undefined : 'Nenhum pagamento registrado no aplicativo.'
              }
            >
              {detail.payments.map((p) => (
                <Row
                  key={p.id}
                  title={name(p.payerId)}
                  subtitle={`${formatDate(p.paidAt)} · registrado por ${name(p.registeredBy)}`}
                  value={formatCurrency(p.amountCents)}
                />
              ))}
            </Section>
            {isAuthor && (
              <Section>
                <Row
                  title="Excluir despesa"
                  destructive
                  onPress={busy ? undefined : confirmDelete}
                />
              </Section>
            )}
          </>
          {/* Registrar pagamento: folha com o valor, sem sair dos detalhes */}
          <Sheet
            visible={!!payer}
            title="Registrar pagamento"
            subtitle={
              payer
                ? `${name(payer)} → ${detail.expense.recipientId ? name(detail.expense.recipientId) : 'fora da casa'} · ${detail.expense.title}`
                : undefined
            }
            error={error}
            onClose={() => {
              if (!busy) setPayer(null);
            }}
            action={busy ? 'Salvando…' : 'Confirmar'}
            actionDisabled={busy}
            onAction={() => void act('pay')}
          >
            <Field
              label="Valor pago (R$)"
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={(v) => {
                setAmount(v);
                request.current = newRequestId();
              }}
            />
            <Text style={styles.sub}>
              Confirme somente um pagamento já feito fora do aplicativo.
            </Text>
          </Sheet>
        </>
      )}
      <ErrorText message={error} />
      {error && detail && (
        <Button
          title="Atualizar dados"
          secondary
          onPress={() => {
            setPayer(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </Page>
  );
}
export function ExpenseForm({ route, navigation }: Props<'Form'>) {
  const { styles, colors } = useTheme();
  const { user } = useAuth();
  const { house, members: allMembers } = useSession();
  const [original, setOriginal] = useState<expenses.ExpenseDetail | null>(null),
    [loading, setLoading] = useState(!!route.params?.expenseId),
    [loadFailed, setLoadFailed] = useState(false);
  const [title, setTitle] = useState(route.params?.initialTitle || ''),
    [total, setTotal] = useState(''),
    [date, setDate] = useState(formatDate(new Date())),
    [recipient, setRecipient] = useState<string | null>(user!.uid),
    [amounts, setAmounts] = useState<Record<string, string>>({}),
    [selected, setSelected] = useState<string[]>(
      allMembers.filter(activeAccount).map((m) => m.userId),
    ),
    [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [dirty, setDirty] = useState(false);
  const saved = useRef(false);
  const request = useRef(newRequestId()),
    lock = useRef(false);
  const id = route.params?.expenseId;
  const frozen = !!original?.payments.length;
  // Conta excluída não entra em despesa nova nem recebe. Ao editar, quem já estava na
  // despesa continua aparecendo para a divisão não mudar sem querer.
  const members = allMembers.filter(
    (m) =>
      activeAccount(m) ||
      original?.splits.some((s) => s.memberId === m.userId) ||
      original?.expense.recipientId === m.userId,
  );
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      let live = true;
      setLoading(true);
      expenses
        .getExpenseDetail(id, user!.uid)
        .then((d) => {
          if (!live) return;
          setOriginal(d);
          setTitle(d.expense.title);
          setTotal(moneyText(d.expense.totalCents));
          setDate(formatDate(d.expense.date));
          setRecipient(d.expense.recipientId);
          setSelected(d.splits.map((s) => s.memberId));
          setAmounts(
            Object.fromEntries(d.splits.map((s) => [s.memberId, moneyText(s.amountCents)])),
          );
          setLoadFailed(false);
        })
        .catch((e) => {
          if (live) {
            setError(e.message);
            setLoadFailed(true);
          }
        })
        .finally(() => {
          if (live) setLoading(false);
        });
      return () => {
        live = false;
      };
    }, [id, user]),
  );
  function changed() {
    setReview(false);
    setDirty(true);
    request.current = newRequestId();
  }
  // Fechar a folha (X, gesto de arrastar ou voltar do Android) com dados preenchidos
  // pede confirmação, como nos apps do sistema. Depois de salvar, fecha direto.
  usePreventRemove(dirty, ({ data }) => {
    if (saved.current) {
      navigation.dispatch(data.action);
      return;
    }
    showAlert('Descartar esta despesa?', 'O que você preencheu será perdido.', [
      { text: 'Continuar editando', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () => navigation.dispatch(data.action),
      },
    ]);
  });
  function values() {
    const totalCents = moneyInput(total),
      when = inputDate(date);
    const splits = selected.map((memberId) => ({
      expenseId: id || '',
      memberId,
      amountCents: memberId === recipient ? 0 : moneyInput(amounts[memberId] || '0'),
    }));
    const valid = validateSplits(splits, totalCents);
    if (!valid.valid) throw new Error(valid.message);
    if (!title.trim() || title.trim().length > 100)
      throw new Error('Informe um título de até 100 caracteres.');
    return { totalCents, when, splits };
  }
  function preview() {
    try {
      values();
      setError(null);
      setReview(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function equal() {
    try {
      const result = calculateEqualSplit(moneyInput(total), selected, recipient);
      setAmounts(Object.fromEntries(result.map((s) => [s.memberId, moneyText(s.amountCents)])));
      changed();
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const v = values();
      let e: Expense;
      if (id && original) {
        e = await expenses.updateExpense({
          expenseId: id,
          userId: user!.uid,
          title,
          date: v.when,
          expectedVersion: original.expense.version,
          requestId: request.current,
          ...(!frozen
            ? { totalCents: v.totalCents, recipientId: recipient, splits: v.splits }
            : {}),
        });
      } else {
        e = await expenses.createExpense({
          houseId: house.id,
          authorId: user!.uid,
          title,
          totalCents: v.totalCents,
          date: v.when,
          competence: expenses.dateKey(v.when).slice(0, 7),
          recipientId: recipient,
          splits: v.splits,
          requestId: request.current,
        });
      }
      saved.current = true;
      if (id) navigation.goBack();
      else navigation.replace('Detail', { expenseId: e.id });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const [showActions, actionSheet] = useActionSheet();
  const recipientName =
    members.find((m) => m.userId === recipient)?.displayName || 'Ninguém — pagamento direto';
  return (
    <Page
      title={review ? 'Conferir despesa' : id ? 'Editar despesa' : 'Nova despesa'}
      subtitle={
        review
          ? 'Confira quem recebe e os valores pendentes.'
          : 'Informe os valores que ainda faltam pagar.'
      }
      sheet={{
        closeIcon: review ? 'back' : 'xmark',
        onClose: () => (review ? setReview(false) : navigation.goBack()),
        action: review ? (busy ? 'Salvando…' : 'Salvar') : 'Avançar',
        actionDisabled: busy || loading || loadFailed,
        onAction: () => (review ? void save() : preview()),
      }}
    >
      {/* O erro aparece no topo: a ação (Avançar/Salvar) fica na barra, longe do fim do formulário. */}
      <ErrorText message={error} />
      {loading ? (
        <Busy />
      ) : loadFailed ? (
        <Text style={styles.sub}>Não foi possível carregar. Volte e abra a despesa novamente.</Text>
      ) : review ? (
        <>
          <View style={[styles.card, { padding: 20, gap: 2 }]}>
            <Text style={styles.sub}>{title} · total</Text>
            <Text style={styles.amount}>{formatCurrency(values().totalCents)}</Text>
            <Text style={[styles.sub, { marginTop: 4 }]}>
              {date} · Quem recebe: {recipientName}
            </Text>
          </View>
          <Section header="Valores que ainda precisam ser pagos">
            {values().splits.map((s) => (
              <Row
                key={s.memberId}
                title={members.find((m) => m.userId === s.memberId)?.displayName ?? ''}
                value={formatCurrency(s.amountCents)}
              />
            ))}
          </Section>
        </>
      ) : (
        <>
          <Field
            label="Título da despesa"
            value={title}
            maxLength={100}
            onChangeText={(v) => {
              setTitle(v);
              changed();
            }}
          />
          <Field
            label="Total da despesa (R$)"
            value={total}
            placeholder="180,00"
            keyboardType="decimal-pad"
            editable={!frozen}
            onChangeText={(v) => {
              setTotal(v);
              changed();
            }}
          />
          <Field
            label="Data (DD/MM/AAAA)"
            value={date}
            keyboardType="numbers-and-punctuation"
            onChangeText={(v) => {
              setDate(v);
              changed();
            }}
          />
          <Text style={styles.label}>Quem vai receber?</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Selecionar quem recebe"
            disabled={frozen}
            onPress={() =>
              // Escolha em menu do sistema (iOS) / folha inferior (Android).
              showActions({
                title: 'Quem vai receber?',
                message: 'Os valores pendentes serão pagos para esta pessoa.',
                options: [
                  ...members.map((m) => ({ id: m.userId as string | null, name: m.displayName })),
                  { id: null, name: 'Ninguém — pagamento direto' },
                ].map((m) => ({
                  label: `${m.name}${recipient === m.id ? ' ✓' : ''}`,
                  onPress: () => {
                    setRecipient(m.id);
                    changed();
                  },
                })),
              })
            }
            style={[styles.input, styles.row]}
          >
            <Text style={{ fontSize: 17, color: colors.primary }}>{recipientName}</Text>
            <DesignIcon name="dropdown" color={colors.primary} />
          </Pressable>
          <Section
            header="Quanto cada um ainda paga"
            footer={
              frozen
                ? 'Há pagamentos registrados. Só o título e a data podem ser alterados.'
                : 'Toque no nome para tirar alguém da divisão. Deixe 0,00 para quem não deve nada.'
            }
          >
            {members.map((m) => {
              const on = selected.includes(m.userId);
              const receives = recipient === m.userId;
              return (
                <View
                  key={m.userId}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    minHeight: 52,
                    paddingRight: 16,
                  }}
                >
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={`${m.displayName} participa da divisão`}
                    accessibilityState={{ checked: on, disabled: frozen }}
                    disabled={frozen}
                    onPress={() => {
                      setSelected((s) =>
                        s.includes(m.userId) ? s.filter((x) => x !== m.userId) : [...s, m.userId],
                      );
                      changed();
                    }}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      minHeight: 52,
                      paddingLeft: 16,
                    }}
                  >
                    <DesignIcon
                      name={on ? 'check' : 'circle'}
                      size={26}
                      color={on ? colors.primary : colors.muted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 17, color: on ? colors.ink : colors.muted }}>
                        {m.displayName}
                      </Text>
                      {receives && on ? (
                        <Text style={{ fontSize: 13, color: colors.muted }}>
                          Recebe os pagamentos
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                  {on && (
                    <TextInput
                      accessibilityLabel={`Valor pendente de ${m.displayName} (R$)`}
                      // Campo vazio mostra a dica 0,00: dá para apagar e digitar sem o valor voltar.
                      value={receives ? '0,00' : (amounts[m.userId] ?? '')}
                      placeholder="0,00"
                      placeholderTextColor={colors.muted}
                      editable={!frozen && !receives}
                      selectTextOnFocus
                      keyboardType="decimal-pad"
                      onChangeText={(v) => {
                        setAmounts((a) => ({ ...a, [m.userId]: v }));
                        changed();
                      }}
                      style={{
                        minWidth: 96,
                        minHeight: 44,
                        textAlign: 'right',
                        fontSize: 17,
                        color: frozen || receives ? colors.muted : colors.ink,
                        fontVariant: ['tabular-nums'],
                      }}
                    />
                  )}
                </View>
              );
            })}
            {!frozen && <Row tint title="Dividir o total igualmente" onPress={equal} />}
          </Section>
        </>
      )}
      {actionSheet}
    </Page>
  );
}
