import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useSession } from './Session';
import { MainRoutes } from './Finance';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Busy, ErrorText, Field, Page, styles } from '@/ui/kit';
import { getMemberBalance } from '@/services/expenseService';
import { MemberBalance } from '@/types/expense';
import { formatCurrency } from '@/utils/formatters';
export function Home({ navigation }: NativeStackScreenProps<MainRoutes, 'Home'>) {
  const { user } = useAuth();
  const { house, members } = useSession();
  const [balance, setBalance] = useState<MemberBalance | null>(null),
    [error, setError] = useState<string | null>(null),
    [retry, setRetry] = useState(0);
  useFocusEffect(
    useCallback(() => {
      void retry;
      let live = true;
      setBalance(null);
      setError(null);
      getMemberBalance(house.id, user!.uid, '')
        .then((b) => {
          if (live) setBalance(b);
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
      return () => {
        live = false;
      };
    }, [house.id, user, retry]),
  );
  return (
    <Page
      title={`Oi, ${user?.displayName.split(' ')[0]}.`}
      subtitle="Tudo da sua casa, no seu ritmo."
    >
      <View style={styles.card}>
        <Text style={styles.heading}>{house.name}</Text>
        <Text style={styles.sub}>{members.length} moradores</Text>
        <Button
          title="Minha casa e convite"
          secondary
          onPress={() => navigation.navigate('House')}
        />
      </View>
      <Text style={styles.heading}>Contas da casa</Text>
      <Text style={styles.sub}>Pendências de todos os meses</Text>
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
      <Text style={styles.sub}>
        Tarefas, compras e notificações serão disponibilizadas na segunda entrega.
      </Text>
    </Page>
  );
}
export function HouseScreen({ navigation }: NativeStackScreenProps<MainRoutes, 'House'>) {
  const { house, members } = useSession();
  const { user, signOut, updateProfile } = useAuth();
  const [phone, setPhone] = useState(user?.phone || ''),
    [notice, setNotice] = useState(''),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  async function save() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await updateProfile({ phone: phone || null });
      setNotice('Contato atualizado.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title={house.name} back={() => navigation.goBack()}>
      <View style={styles.card}>
        <Text style={styles.sub}>CÓDIGO DE CONVITE</Text>
        <Text style={styles.amount}>{house.inviteCode}</Text>
        <Button
          title="Copiar código"
          secondary
          onPress={() =>
            void Clipboard.setStringAsync(house.inviteCode)
              .then(() => setNotice('Código copiado.'))
              .catch(() => setError('Não foi possível copiar.'))
          }
        />
      </View>
      <Text style={styles.heading}>Moradores</Text>
      {members.map((m) => (
        <View key={m.userId} style={styles.card}>
          <Text style={styles.heading}>
            {m.displayName}
            {m.userId === user?.uid ? ' (você)' : ''}
          </Text>
        </View>
      ))}
      <Field
        label="Seu telefone com DDD e código do país (opcional)"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
      />
      <Button
        title={busy ? 'Salvando…' : 'Salvar contato'}
        disabled={busy}
        onPress={() => void save()}
      />
      {!!notice && <Text style={styles.sub}>{notice}</Text>}
      <ErrorText message={error} />
      <Button
        title="Sair da conta"
        secondary
        onPress={() => void signOut().catch((e) => setError(e.message))}
      />
    </Page>
  );
}
