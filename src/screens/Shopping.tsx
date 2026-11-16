import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '@/contexts/AuthContext';
import { useSession } from './Session';
import { useNudgeSender } from './Nudges';
import { MainRoutes } from './Finance';
import {
  Button,
  Busy,
  ErrorText,
  Field,
  IconButton,
  MonthSwitcher,
  Page,
  Row,
  Section,
  Segmented,
  useTheme,
  Sheet,
} from '@/ui/kit';
import { EmptyState } from '@/ui/EmptyState';
import { useActionSheet } from '@/ui/ActionSheet';
import { DesignIcon } from '@/ui/DesignIcon';
import { AccountButton } from '@/ui/AccountButton';
import * as shoppingService from '@/services/shoppingService';
import { ShoppingItem, ShoppingItemStatus } from '@/types/shopping';
import {
  formatCompetence,
  formatDate,
  formatDateTime,
  getCurrentCompetence,
} from '@/utils/formatters';
import { newRequestId } from '@/services/api';

type ShoppingTab = 'pending' | 'in_cart' | 'bought';

export function ShoppingScreen({
  navigation,
  route,
}: NativeStackScreenProps<MainRoutes, 'Shopping'>) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { house, members, refresh } = useSession();

  const [tab, setTab] = useState<ShoppingTab>('pending');
  const [month, setMonth] = useState(getCurrentCompetence());
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [busy, setBusy] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reconnectSeq, setReconnectSeq] = useState(0);

  // Form states
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingItem, setEditingItem] = useState<ShoppingItem | null>(null);
  const addRequestId = useRef(newRequestId());

  useEffect(() => {
    void reconnectSeq;
    setBusy(true);
    setError(null);

    const unsubscribe = shoppingService.subscribeHouseShoppingItems(
      house.id,
      user!.uid,
      (updatedItems) => {
        setItems(updatedItems);
        setBusy(false);
      },
      (err) => {
        setError(err.message || 'Falha na conexão com a lista de compras.');
        setBusy(false);
      },
    );

    return () => unsubscribe();
  }, [house.id, user, reconnectSeq]);

  const handleReconnect = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const [, updatedItems] = await Promise.all([
        refresh(),
        shoppingService.getHouseShoppingItems(house.id, user!.uid),
      ]);
      setItems(updatedItems);
      setReconnectSeq((v) => v + 1);
    } catch (e) {
      setError((e as Error).message || 'Não foi possível reconectar.');
    } finally {
      setBusy(false);
    }
  }, [house.id, refresh, user]);

  function shiftMonth(delta: number) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  function getMemberName(userId: string | null | undefined) {
    if (!userId) return 'Morador';
    if (userId === user?.uid) return 'Você';
    const found = members.find((m) => m.userId === userId);
    return found?.displayName || 'Morador';
  }

  // Atalho "Item de compra" do Início: abre direto a folha de novo item.
  useEffect(() => {
    if (route.params?.create) {
      setEditingItem(null);
      setShowAddForm(true);
    }
  }, [route.params?.create]);

  const [showActions, actionSheet] = useActionSheet();
  const nudge = useNudgeSender();
  // Quem pode ser lembrado de comprar: os outros moradores com conta ativa.
  const others = members.filter(
    (m) =>
      m.userId !== user?.uid && m.activeAccount !== false && m.displayName !== 'Conta excluída',
  );
  function askWhoToNudge(item: ShoppingItem) {
    const target = { kind: 'shopping' as const, refId: item.id, title: item.name };
    // Espera o menu anterior fechar antes de abrir a próxima pergunta (necessário no iOS).
    setTimeout(() => {
      if (others.length === 1) nudge.ask(target, others[0]);
      else
        showActions({
          title: `Lembrar quem de comprar ${item.name}?`,
          options: others.map((m) => ({
            label: m.displayName,
            onPress: () => setTimeout(() => nudge.ask(target, m), 400),
          })),
        });
    }, 400);
  }

  function resetForm() {
    setName('');
    setQuantity('1');
    setNotes('');
    setEditingItem(null);
    setShowAddForm(false);
    setError(null);
  }

  function startEditItem(item: ShoppingItem) {
    setError(null);
    setEditingItem(item);
    setName(item.name);
    setQuantity(String(item.quantity));
    setNotes(item.notes || '');
    setShowAddForm(true);
  }

  async function handleSaveItem() {
    if (actionBusy) return;
    if (!name.trim()) {
      setError('Informe o nome do item.');
      return;
    }

    const qty = parseInt(quantity, 10);
    if (isNaN(qty) || qty < 1) {
      setError('A quantidade deve ser de no mínimo 1.');
      return;
    }

    setActionBusy(true);
    setError(null);
    try {
      if (editingItem) {
        await shoppingService.updateShoppingItem({
          itemId: editingItem.id,
          userId: user!.uid,
          name: name.trim(),
          quantity: qty,
          notes: notes.trim() || null,
          expectedVersion: editingItem.version,
        });
      } else {
        await shoppingService.addShoppingItem({
          houseId: house.id,
          userId: user!.uid,
          name: name.trim(),
          quantity: qty,
          notes: notes.trim() || undefined,
          requestId: addRequestId.current,
        });
        addRequestId.current = newRequestId();
      }
      resetForm();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleStatusChange(item: ShoppingItem, newStatus: ShoppingItemStatus) {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    try {
      await shoppingService.updateShoppingItemStatus(item.id, user!.uid, newStatus, {
        expectedVersion: item.version,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDelete(itemId: string) {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    try {
      await shoppingService.deleteShoppingItem(itemId, user!.uid);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }

  function buildExpenseTitle(targetItems: Array<{ name: string; quantity: number }>): string {
    if (targetItems.length === 0) return 'Compras da casa';
    if (targetItems.length === 1) {
      const single = targetItems[0];
      return `Compra: ${single.quantity}x ${single.name}`.slice(0, 100);
    }
    const summary = targetItems.map((i) => `${i.quantity}x ${i.name}`).join(', ');
    return `Compras: ${summary}`.slice(0, 100);
  }

  async function handleConfirmAndCreateExpense(targetItems: ShoppingItem[]) {
    if (actionBusy || targetItems.length === 0) return;
    setActionBusy(true);
    setError(null);
    try {
      for (const item of targetItems) {
        if (item.status !== 'bought') {
          await shoppingService.updateShoppingItemStatus(item.id, user!.uid, 'bought', {
            expectedVersion: item.version,
          });
        }
      }
      navigation.navigate('Form', {
        initialTitle: buildExpenseTitle(targetItems),
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }

  // A lista atual continua mostrando itens não comprados mesmo se criados em meses anteriores
  const filteredActiveItems = items.filter((item) => item.status === tab);
  // O histórico de compras usa a data de compra (boughtAt) e preserva compras anteriores
  const monthlyBoughtEntries = shoppingService.filterShoppingHistoryByMonth(items, month);

  return (
    <Page
      title="Compras"
      subtitle="Confira a lista antes de ir ao mercado."
      actions={
        <>
          <IconButton
            icon="plus"
            label="Adicionar item à lista"
            onPress={() => {
              resetForm();
              addRequestId.current = newRequestId();
              setShowAddForm(true);
            }}
          />
          <AccountButton />
        </>
      }
      onRefresh={async () => {
        setError(null);
        try {
          const [, updatedItems] = await Promise.all([
            refresh(),
            shoppingService.getHouseShoppingItems(house.id, user!.uid),
          ]);
          setItems(updatedItems);
        } catch (e) {
          setError((e as Error).message);
        }
      }}
    >
      {/* Visões da lista */}
      <Segmented
        options={[
          `A comprar (${items.filter((i) => i.status === 'pending').length})`,
          `No carrinho (${items.filter((i) => i.status === 'in_cart').length})`,
          'Comprados',
        ]}
        selected={(['pending', 'in_cart', 'bought'] as const).indexOf(tab)}
        onChange={(i) => setTab((['pending', 'in_cart', 'bought'] as const)[i])}
      />

      <ErrorText message={error} />
      {!!error && (
        <Button
          title="Tentar novamente / Reconectar"
          secondary
          disabled={busy || actionBusy}
          onPress={() => void handleReconnect()}
        />
      )}

      {/* Seletor de mês para o Histórico de Compras */}
      {tab === 'bought' && (
        <MonthSwitcher
          label={formatCompetence(month)}
          onPrevious={() => shiftMonth(-1)}
          onNext={() => shiftMonth(1)}
        />
      )}

      {/* Adicionar ou editar item: folha sobre a tela */}
      <Sheet
        visible={showAddForm}
        title={editingItem ? 'Editar item' : 'Novo item'}
        subtitle="Todos da casa poderão acompanhar o item."
        error={error}
        onClose={() => {
          if (!actionBusy) resetForm();
        }}
        action={actionBusy ? 'Salvando…' : editingItem ? 'Salvar' : 'Adicionar'}
        actionDisabled={actionBusy}
        onAction={() => void handleSaveItem()}
      >
        <Field
          label="Nome do produto"
          placeholder="Ex: Detergente, Café em pó"
          value={name}
          onChangeText={(v) => {
            setName(v);
            addRequestId.current = newRequestId();
          }}
        />
        <Field
          label="Quantidade"
          placeholder="1"
          value={quantity}
          onChangeText={(v) => {
            setQuantity(v);
            addRequestId.current = newRequestId();
          }}
          keyboardType="number-pad"
        />
        <Field
          label="Observação (opcional)"
          placeholder="Ex: Marca preferida ou tamanho"
          value={notes}
          onChangeText={(v) => {
            setNotes(v);
            addRequestId.current = newRequestId();
          }}
        />
      </Sheet>

      {/* Ações em lote */}
      {!busy && tab === 'in_cart' && filteredActiveItems.length > 0 && (
        <Button
          title={`Finalizar carrinho (${filteredActiveItems.length}) e lançar despesa`}
          icon="checkmark"
          disabled={actionBusy}
          onPress={() => void handleConfirmAndCreateExpense(filteredActiveItems)}
        />
      )}

      {!busy && tab === 'bought' && monthlyBoughtEntries.length > 0 && (
        <Button
          title={`Lançar despesa dos comprados em ${formatCompetence(month)} (${monthlyBoughtEntries.length})`}
          disabled={actionBusy}
          onPress={() =>
            navigation.navigate('Form', {
              initialTitle: buildExpenseTitle(
                monthlyBoughtEntries.map((e) => ({ name: e.item.name, quantity: e.quantity })),
              ),
            })
          }
        />
      )}

      {/* Listagem */}
      {busy ? (
        <Busy />
      ) : tab === 'bought' ? (
        monthlyBoughtEntries.length === 0 ? (
          <EmptyState
            illustration="compras"
            title="Nada comprado neste mês"
            message={`Os itens comprados em ${formatCompetence(month)} aparecem aqui.`}
          />
        ) : (
          <Section header={`Comprados em ${formatCompetence(month)}`}>
            {monthlyBoughtEntries.map((entry) => {
              const { item, boughtAt, boughtBy, quantity: boughtQty } = entry;
              const isCurrentlyBought = item.status === 'bought';
              return (
                <Row
                  key={entry.key}
                  leading={<DesignIcon name="check" size={26} color={colors.success} />}
                  title={item.name}
                  subtitle={`${boughtQty} un. · ${getMemberName(boughtBy)} · ${formatDateTime(boughtAt)}${
                    isCurrentlyBought ? '' : ' · de volta à lista'
                  }`}
                  menu
                  accessibilityLabel={`${item.name}, comprado por ${getMemberName(boughtBy)}. Abrir ações`}
                  onPress={() =>
                    showActions({
                      title: item.name,
                      message: `Adicionado por ${getMemberName(item.addedBy)} em ${formatDate(item.addedAt)}.`,
                      options: [
                        {
                          label: 'Lançar como despesa',
                          onPress: () =>
                            navigation.navigate('Form', {
                              initialTitle: buildExpenseTitle([
                                { name: item.name, quantity: boughtQty },
                              ]),
                            }),
                        },
                        ...(isCurrentlyBought
                          ? [
                              {
                                label: 'Adicionar à lista novamente',
                                onPress: () => void handleStatusChange(item, 'pending'),
                              },
                            ]
                          : []),
                        {
                          label: 'Excluir item',
                          destructive: true,
                          onPress: () => void handleDelete(item.id),
                        },
                      ],
                    })
                  }
                />
              );
            })}
          </Section>
        )
      ) : filteredActiveItems.length === 0 ? (
        <EmptyState
          illustration="compras"
          title={tab === 'pending' ? 'Lista em dia' : 'Carrinho vazio'}
          message={
            tab === 'pending'
              ? 'Nada para comprar agora. Quando algo acabar, adicione aqui e a casa toda vê.'
              : 'Os itens que alguém colocar no carrinho aparecem aqui.'
          }
        />
      ) : (
        <Section header={tab === 'pending' ? 'A comprar' : 'No carrinho'}>
          {filteredActiveItems.map((item) => {
            const inCart = item.status === 'in_cart';
            const subtitle = [
              `${item.quantity} un.`,
              item.notes,
              `Adicionado por ${getMemberName(item.addedBy)}`,
              others.some((m) => nudge.wasSent(item.id, m.userId)) ? 'lembrete enviado' : null,
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <Row
                key={item.id}
                leading={
                  // Toque rápido: pendente → carrinho → comprado.
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      inCart
                        ? `Confirmar compra de ${item.name}`
                        : `Colocar ${item.name} no carrinho`
                    }
                    disabled={actionBusy}
                    hitSlop={8}
                    onPress={() => void handleStatusChange(item, inCart ? 'bought' : 'in_cart')}
                    style={{
                      width: 32,
                      height: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <DesignIcon
                      name={inCart ? 'cart' : 'circle'}
                      size={26}
                      color={inCart ? colors.primary : colors.muted}
                    />
                  </Pressable>
                }
                title={item.name}
                subtitle={subtitle}
                menu
                accessibilityLabel={`${item.name}, ${inCart ? 'no carrinho' : 'pendente'}. Abrir ações`}
                onPress={() =>
                  showActions({
                    title: item.name,
                    message:
                      item.lastChangedBy !== item.addedBy
                        ? `Última alteração por ${getMemberName(item.lastChangedBy)} em ${formatDateTime(item.lastChangedAt)}.`
                        : `Adicionado por ${getMemberName(item.addedBy)} em ${formatDate(item.addedAt)}.`,
                    options: [
                      ...(inCart
                        ? [
                            {
                              label: 'Confirmar compra',
                              onPress: () => void handleStatusChange(item, 'bought'),
                            },
                            {
                              label: 'Confirmar e lançar despesa',
                              onPress: () => void handleConfirmAndCreateExpense([item]),
                            },
                            {
                              label: 'Voltar para pendente',
                              onPress: () => void handleStatusChange(item, 'pending'),
                            },
                          ]
                        : [
                            {
                              label: 'Colocar no carrinho',
                              onPress: () => void handleStatusChange(item, 'in_cart'),
                            },
                          ]),
                      ...(others.length > 0
                        ? [
                            {
                              label: 'Lembrar alguém de comprar',
                              onPress: () => askWhoToNudge(item),
                            },
                          ]
                        : []),
                      { label: 'Editar item', onPress: () => startEditItem(item) },
                      {
                        label: 'Excluir item',
                        destructive: true,
                        onPress: () => void handleDelete(item.id),
                      },
                    ],
                  })
                }
              />
            );
          })}
        </Section>
      )}
      {actionSheet}
    </Page>
  );
}
