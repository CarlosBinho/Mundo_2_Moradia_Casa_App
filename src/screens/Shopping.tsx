import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '@/contexts/AuthContext';
import { useSession } from './Session';
import { MainRoutes } from './Finance';
import { Button, Busy, ErrorText, Field, Page, useTheme } from '@/ui/kit';
import * as shoppingService from '@/services/shoppingService';
import { ShoppingItem, ShoppingItemStatus } from '@/types/shopping';
import { formatDate } from '@/utils/formatters';

type ShoppingTab = 'pending' | 'in_cart' | 'bought';

export function ShoppingScreen({ navigation }: NativeStackScreenProps<MainRoutes, 'Shopping'>) {
  const { styles, colors } = useTheme();
  const { user } = useAuth();
  const { house, members, refresh } = useSession();

  const [tab, setTab] = useState<ShoppingTab>('pending');
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [busy, setBusy] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  useEffect(() => {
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
        setError(err.message);
        setBusy(false);
      },
    );

    return () => unsubscribe();
  }, [house.id, user]);

  function getMemberName(userId: string) {
    if (userId === user?.uid) return 'Você';
    const found = members.find((m) => m.userId === userId);
    return found?.displayName || 'Morador';
  }

  async function handleAddItem() {
    if (actionBusy) return;
    if (!name.trim()) {
      setError('Informe o nome do item para adicionar.');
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
      await shoppingService.addShoppingItem({
        houseId: house.id,
        userId: user!.uid,
        name: name.trim(),
        quantity: qty,
        notes: notes.trim() || undefined,
      });
      setName('');
      setQuantity('1');
      setNotes('');
      setShowAddForm(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleStatusChange(itemId: string, newStatus: ShoppingItemStatus) {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    try {
      await shoppingService.updateShoppingItemStatus(itemId, user!.uid, newStatus);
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

  function buildExpenseTitle(targetItems: ShoppingItem[]): string {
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
          await shoppingService.updateShoppingItemStatus(item.id, user!.uid, 'bought');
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

  const filteredItems = items.filter((item) => item.status === tab);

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

      {/* Adicionar item */}
      {!showAddForm ? (
        <Button
          title="+ Adicionar item à lista"
          secondary
          onPress={() => {
            setError(null);
            setShowAddForm(true);
          }}
        />
      ) : (
        <View style={[styles.card, { borderColor: colors.primary }]}>
          <Text style={styles.heading}>Novo Item de Compra</Text>
          <Field
            label="Nome do produto"
            placeholder="Ex: Detergente, Café em pó"
            value={name}
            onChangeText={setName}
          />
          <Field
            label="Quantidade"
            placeholder="1"
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="number-pad"
          />
          <Field
            label="Observação (opcional)"
            placeholder="Ex: Marca preferida ou tamanho"
            value={notes}
            onChangeText={setNotes}
          />

          <Button
            title={actionBusy ? 'Adicionando...' : 'Confirmar e adicionar'}
            disabled={actionBusy}
            onPress={handleAddItem}
          />
          <Button
            title="Cancelar"
            secondary
            onPress={() => {
              setShowAddForm(false);
              setError(null);
            }}
          />
        </View>
      )}

      {/* Listagem */}
      {!busy && tab === 'in_cart' && filteredItems.length > 0 && (
        <Button
          title={`✓ Finalizar carrinho (${filteredItems.length}) e lançar despesa`}
          disabled={actionBusy}
          onPress={() => handleConfirmAndCreateExpense(filteredItems)}
        />
      )}

      {!busy && tab === 'bought' && filteredItems.length > 0 && (
        <Button
          title={`Lançar despesa dos comprados (${filteredItems.length})`}
          disabled={actionBusy}
          onPress={() =>
            navigation.navigate('Form', {
              initialTitle: buildExpenseTitle(filteredItems),
            })
          }
        />
      )}

      {busy ? (
        <Busy />
      ) : filteredItems.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.sub}>
            {tab === 'pending'
              ? 'Nenhum item pendente para comprar! A despensa está em dia.'
              : tab === 'in_cart'
                ? 'Nenhum item adicionado ao carrinho no momento.'
                : 'Nenhum item comprado registrado ainda.'}
          </Text>
        </View>
      ) : (
        filteredItems.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.heading}>
                {item.quantity}x {item.name}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '600',
                  color:
                    item.status === 'bought'
                      ? colors.success
                      : item.status === 'in_cart'
                        ? colors.warning
                        : colors.primary,
                }}
              >
                {item.status === 'bought'
                  ? 'Comprado'
                  : item.status === 'in_cart'
                    ? 'No carrinho'
                    : 'Pendente'}
              </Text>
            </View>

            {!!item.notes && <Text style={styles.sub}>Obs: {item.notes}</Text>}
            <Text style={[styles.sub, { fontSize: 12 }]}>
              Adicionado por {getMemberName(item.addedBy)} em {formatDate(item.addedAt)}
            </Text>
            {item.lastChangedBy !== item.addedBy && (
              <Text style={[styles.sub, { fontSize: 12 }]}>
                Última alteração por {getMemberName(item.lastChangedBy)}
              </Text>
            )}
            {item.boughtAt && (
              <Text style={[styles.sub, { fontSize: 12, color: colors.success }]}>
                Comprado em {formatDate(item.boughtAt)}
              </Text>
            )}

            {/* Ações de Estado */}
            <View style={{ marginTop: 8, gap: 8 }}>
              {item.status === 'pending' && (
                <Button
                  title="🛒 Colocar no carrinho"
                  disabled={actionBusy}
                  onPress={() => handleStatusChange(item.id, 'in_cart')}
                />
              )}

              {item.status === 'in_cart' && (
                <>
                  <Button
                    title="✓ Confirmar compra"
                    disabled={actionBusy}
                    onPress={() => handleStatusChange(item.id, 'bought')}
                  />
                  <Button
                    title="Confirmar e lançar despesa"
                    secondary
                    disabled={actionBusy}
                    onPress={() => handleConfirmAndCreateExpense([item])}
                  />
                  <Button
                    title="↩ Voltar para pendente"
                    secondary
                    disabled={actionBusy}
                    onPress={() => handleStatusChange(item.id, 'pending')}
                  />
                </>
              )}

              {item.status === 'bought' && (
                <>
                  <Button
                    title="Lançar como despesa"
                    disabled={actionBusy}
                    onPress={() =>
                      navigation.navigate('Form', {
                        initialTitle: buildExpenseTitle([item]),
                      })
                    }
                  />
                  <Button
                    title="↻ Adicionar à lista novamente"
                    secondary
                    disabled={actionBusy}
                    onPress={() => handleStatusChange(item.id, 'pending')}
                  />
                </>
              )}

              <Button
                title="Excluir item"
                danger
                disabled={actionBusy}
                onPress={() => handleDelete(item.id)}
              />
            </View>
          </View>
        ))
      )}
    </Page>
  );
}
