import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { NavigationProp, useNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import * as Notifications from 'expo-notifications';
import { useAuth } from '@/contexts/AuthContext';
import { Entry, HouseEntry } from '@/screens/Entry';
import { Accounts, Detail, ExpenseForm, MainRoutes } from '@/screens/Finance';
import { Home, HouseScreen } from '@/screens/Home';
import { TasksScreen } from '@/screens/Tasks';
import { ShoppingScreen } from '@/screens/Shopping';
import { Session } from '@/screens/Session';
import { NudgesProvider } from '@/screens/Nudges';
import { House, HouseMember } from '@/types/house';
import * as service from '@/services/houseService';
import * as notificationService from '@/services/notificationService';
import * as nudgeService from '@/services/nudgeService';
import { Busy, Button, ErrorText, Page, TabInsetContext } from '@/ui/kit';
import { FloatingTabBar } from '@/ui/TabBar';
const Stack = createNativeStackNavigator<MainRoutes & { Tabs: undefined }>();
const Tab = createBottomTabNavigator<MainRoutes>();

/** Abas principais: Início, Contas, Tarefas e Compras. */
function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false }}
      screenLayout={({ children }) => (
        <TabInsetContext.Provider value>{children}</TabInsetContext.Provider>
      )}
    >
      <Tab.Screen name="Home" component={Home} options={{ title: 'Início' }} />
      <Tab.Screen name="Accounts" component={Accounts} options={{ title: 'Contas' }} />
      <Tab.Screen name="Tasks" component={TasksScreen} options={{ title: 'Tarefas' }} />
      <Tab.Screen name="Shopping" component={ShoppingScreen} options={{ title: 'Compras' }} />
    </Tab.Navigator>
  );
}

if (Platform.OS !== 'web') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {
    // Ignorar se o ambiente não suportar handler nativo
  }
}

function NotificationNavigationBridge({ houseId, userId }: { houseId: string; userId: string }) {
  const navigation = useNavigation<NavigationProp<MainRoutes>>();

  useEffect(() => {
    void notificationService.requestAndRegisterPushNotifications(userId);
  }, [userId]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;

    const handleResponse = (response: unknown) => {
      if (!active) return;
      // Lembrete de um morador: abre a conta, a tarefa ou a lista de compras.
      const nudge = nudgeService.extractNudgeFromNotification(response);
      if (nudge) {
        if (nudge.houseId && nudge.houseId !== houseId) return;
        void nudgeService.markNudgeSeen(nudge.nudgeId).catch(() => {});
        if (nudge.kind === 'expense') navigation.navigate('Detail', { expenseId: nudge.refId });
        else if (nudge.kind === 'task')
          navigation.navigate('Tasks', { highlightOccurrenceId: nudge.refId });
        else navigation.navigate('Shopping');
        return;
      }
      const target = notificationService.extractOccurrenceTargetFromNotification(response);
      if (!target) return;
      if (target.houseId && target.houseId !== houseId) return;
      navigation.navigate('Tasks', { highlightOccurrenceId: target.occurrenceId });
    };

    try {
      Notifications.getLastNotificationResponseAsync()
        .then((lastResponse) => {
          if (lastResponse) handleResponse(lastResponse);
        })
        .catch(() => {});

      const sub = Notifications.addNotificationResponseReceivedListener((response) => {
        handleResponse(response);
      });

      return () => {
        active = false;
        sub.remove();
      };
    } catch {
      return () => {
        active = false;
      };
    }
  }, [houseId, navigation]);

  return null;
}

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
      <NudgesProvider>
        <NotificationNavigationBridge houseId={house.id} userId={user!.uid} />
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Tabs" component={MainTabs} options={{ title: 'Moradia' }} />
          <Stack.Screen name="Detail" component={Detail} options={{ title: 'Despesa' }} />
          {/* Criar e editar despesa abrem como folha (sheet), como no iOS. */}
          {/* No Android abre como diálogo em tela cheia subindo de baixo, igual às outras folhas. */}
          <Stack.Screen
            name="Form"
            component={ExpenseForm}
            options={
              Platform.OS === 'ios'
                ? { title: 'Nova despesa', presentation: 'modal' }
                : {
                    title: 'Nova despesa',
                    presentation: 'fullScreenModal',
                    animation: 'slide_from_bottom',
                  }
            }
          />
          <Stack.Screen name="House" component={HouseScreen} options={{ title: 'Minha casa' }} />
        </Stack.Navigator>
      </NudgesProvider>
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
