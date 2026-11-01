import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '@/contexts/AuthContext';
import { useSession } from './Session';
import { MainRoutes } from './Finance';
import { Button, Busy, ErrorText, Field, Page, useTheme } from '@/ui/kit';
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

export function ShoppingScreen({ navigation }: NativeStackScreenProps<MainRoutes, 'Shopping'>) {
  const { styles, colors } = useTheme();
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
      title="Lista de compras"
      subtitle="Colaboração em tempo real para os suprimentos da moradia."
      back={() => navigation.goBack()}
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
            A comprar ({items.filter((i) => i.status === 'pending').length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('in_cart')}
          style={[
            { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
            tab === 'in_cart' && { backgroundColor: colors.surface },
          ]}
        >
          <Text
            style={[
              styles.heading,
              { fontSize: 13 },
              tab === 'in_cart' && { color: colors.primary },
            ]}
          >
            No carrinho ({items.filter((i) => i.status === 'in_cart').length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('bought')}
          style={[
            { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
            tab === 'bought' && { backgroundColor: colors.surface },
          ]}
        >
          <Text
            style={[
              styles.heading,
              { fontSize: 13 },
              tab === 'bought' && { color: colors.primary },
            ]}
          >
            Comprados
          </Text>
        </Pressable>
      </View>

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
        <View style={[styles.card, styles.row]}>
          <Button title="‹" secondary onPress={() => shiftMonth(-1)} />
          <Text accessibilityLabel="Mês do histórico de compras" style={styles.heading}>
            {formatCompetence(month)}
          </Text>
          <Button title="›" secondary onPress={() => shiftMonth(1)} />
        </View>
      )}

      {/* Adicionar ou Editar item */}
      {!showAddForm ? (
        <Button
          title="+ Adicionar item à lista"
          secondary
          onPress={() => {
            resetForm();
            addRequestId.current = newRequestId();
            setShowAddForm(true);
          }}
        />
      ) : (
        <View style={[styles.card, { borderColor: colors.primary }]}>
          <Text style={styles.heading}>
            {editingItem ? 'Editar Item de Compra' : 'Novo Item de Compra'}
          </Text>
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

          <Button
            title={
              actionBusy
                ? 'Salvando...'
                : editingItem
                  ? 'Salvar alterações'
                  : 'Confirmar e adicionar'
            }
            disabled={actionBusy}
            onPress={() => void handleSaveItem()}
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

      {/* Ações em lote */}
      {!busy && tab === 'in_cart' && filteredActiveItems.length > 0 && (
        <Button
          title={`✓ Finalizar carrinho (${filteredActiveItems.length}) e lançar despesa`}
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
          <View style={styles.card}>
            <Text style={styles.sub}>
              Nenhum item comprado registrado em {formatCompetence(month)}.
            </Text>
          </View>
        ) : (
          monthlyBoughtEntries.map((entry) => {
            const { item, boughtAt, boughtBy, quantity: boughtQty } = entry;
            const isCurrentlyBought = item.status === 'bought';

            return (
              <View key={entry.key} style={styles.card}>
                <View style={styles.row}>
                  <Text style={[styles.heading, { flex: 1 }]}>
                    {boughtQty}x {item.name}
                  </Text>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: colors.success,
                    }}
                  >
                    Comprado
                  </Text>
                </View>

                {!!item.notes && <Text style={styles.sub}>Obs: {item.notes}</Text>}
                <Text style={[styles.sub, { fontSize: 12, color: colors.success }]}>
                  Comprado em {formatDateTime(boughtAt)} por {getMemberName(boughtBy)}
                </Text>
                <Text style={[styles.sub, { fontSize: 12 }]}>
                  Adicionado originalmente por {getMemberName(item.addedBy)} em{' '}
                  {formatDate(item.addedAt)}
                </Text>
                {!isCurrentlyBought && (
                  <Text style={[styles.sub, { fontSize: 12, color: colors.primary }]}>
                    Status atual: {item.status === 'in_cart' ? 'No carrinho' : 'Pendente'} novamente
                    na lista ativa (histórico de compra preservado)
                  </Text>
                )}

                <View style={{ marginTop: 8, gap: 8 }}>
                  <Button
                    title="Lançar como despesa"
                    disabled={actionBusy}
                    onPress={() =>
                      navigation.navigate('Form', {
                        initialTitle: buildExpenseTitle([{ name: item.name, quantity: boughtQty }]),
                      })
                    }
                  />
                  {isCurrentlyBought && (
                    <Button
                      title="↻ Adicionar à lista novamente"
                      secondary
                      disabled={actionBusy}
                      onPress={() => void handleStatusChange(item, 'pending')}
                    />
                  )}
                  <Button
                    title="Excluir item"
                    danger
                    disabled={actionBusy}
                    onPress={() => void handleDelete(item.id)}
                  />
                </View>
              </View>
            );
          })
        )
      ) : filteredActiveItems.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.sub}>
            {tab === 'pending'
              ? 'Nenhum item pendente para comprar! A despensa está em dia.'
              : 'Nenhum item adicionado ao carrinho no momento.'}
          </Text>
        </View>
      ) : (
        filteredActiveItems.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.row}>
              <Text style={[styles.heading, { flex: 1 }]}>
                {item.quantity}x {item.name}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '600',
                  color: item.status === 'in_cart' ? colors.warning : colors.primary,
                }}
              >
                {item.status === 'in_cart' ? 'No carrinho' : 'Pendente'}
              </Text>
            </View>

            {!!item.notes && <Text style={styles.sub}>Obs: {item.notes}</Text>}
            <Text style={[styles.sub, { fontSize: 12 }]}>
              Adicionado por {getMemberName(item.addedBy)} em {formatDate(item.addedAt)}
            </Text>
            {item.lastChangedBy !== item.addedBy && (
              <Text style={[styles.sub, { fontSize: 12 }]}>
                Última alteração por {getMemberName(item.lastChangedBy)} em{' '}
                {formatDateTime(item.lastChangedAt)}
              </Text>
            )}
            {!!item.lastBoughtAt && (
              <Text style={[styles.sub, { fontSize: 12, color: colors.success }]}>
                Última compra anterior em {formatDate(item.lastBoughtAt)} por{' '}
                {getMemberName(item.lastBoughtBy || item.lastChangedBy)}
              </Text>
            )}

            {/* Ações de Estado */}
            <View style={{ marginTop: 8, gap: 8 }}>
              {item.status === 'pending' && (
                <Button
                  title="🛒 Colocar no carrinho"
                  disabled={actionBusy}
                  onPress={() => void handleStatusChange(item, 'in_cart')}
                />
              )}

              {item.status === 'in_cart' && (
                <>
                  <Button
                    title="✓ Confirmar compra"
                    disabled={actionBusy}
                    onPress={() => void handleStatusChange(item, 'bought')}
                  />
                  <Button
                    title="Confirmar e lançar despesa"
                    secondary
                    disabled={actionBusy}
                    onPress={() => void handleConfirmAndCreateExpense([item])}
                  />
                  <Button
                    title="↩ Voltar para pendente"
                    secondary
                    disabled={actionBusy}
                    onPress={() => void handleStatusChange(item, 'pending')}
                  />
                </>
              )}

              <Button
                title="Editar item"
                secondary
                disabled={actionBusy}
                onPress={() => startEditItem(item)}
              />

              <Button
                title="Excluir item"
                danger
                disabled={actionBusy}
                onPress={() => void handleDelete(item.id)}
              />
            </View>
          </View>
        ))
      )}
    </Page>
  );
}
