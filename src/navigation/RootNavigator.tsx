import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '@/contexts/AuthContext';
import { Entry, HouseEntry } from '@/screens/Entry';
import { Accounts, Detail, ExpenseForm, MainRoutes } from '@/screens/Finance';
import { Home, HouseScreen } from '@/screens/Home';
import { TasksScreen } from '@/screens/Tasks';
import { ShoppingScreen } from '@/screens/Shopping';
import { Session } from '@/screens/Session';
import { House, HouseMember } from '@/types/house';
import * as service from '@/services/houseService';
import { Busy, Button, ErrorText, Page } from '@/ui/kit';
const Stack = createNativeStackNavigator<MainRoutes>();
function SignedIn() {
  const { user, signOut } = useAuth();
  const [house, setHouse] = useState<House | null>(null),
    [members, setMembers] = useState<HouseMember[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState<string | null>(null);
  const live = useRef(true);
  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const h = await service.getUserHouse(user!.uid);
      const m = h ? await service.getHouseMembers(h.id, user!.uid) : [];
      if (live.current) {
        setHouse(h);
        setMembers(m);
      }
    } catch (e) {
      if (live.current) setError((e as Error).message);
    } finally {
      if (live.current) setLoading(false);
    }
  }, [user]);
  useEffect(() => {
    live.current = true;
    void refresh();
    return () => {
      live.current = false;
    };
  }, [refresh]);
  if (loading)
    return (
      <Page title="Carregando sua casa">
        <Busy />
      </Page>
    );
  if (error)
    return (
      <Page title="Não foi possível carregar">
        <ErrorText message={error} />
        <Button title="Tentar novamente" onPress={() => void refresh()} />
        <Button
          title="Sair"
          secondary
          onPress={() => void signOut().catch((e) => setError(e.message))}
        />
      </Page>
    );
  if (!house) return <HouseEntry onReady={refresh} />;
  return (
    <Session.Provider value={{ house, members, refresh }}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Home" component={Home} />
        <Stack.Screen name="Accounts" component={Accounts} />
        <Stack.Screen name="Detail" component={Detail} />
        <Stack.Screen name="Form" component={ExpenseForm} />
        <Stack.Screen name="House" component={HouseScreen} />
        <Stack.Screen name="Tasks" component={TasksScreen} />
        <Stack.Screen name="Shopping" component={ShoppingScreen} />
      </Stack.Navigator>
    </Session.Provider>
  );
}
export function RootNavigator() {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <Page title="Moradia">
        <Busy />
      </Page>
    );
  return user ? <SignedIn key={user.uid} /> : <Entry />;
}
