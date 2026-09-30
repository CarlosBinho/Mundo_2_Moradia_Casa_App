import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { AuthProvider } from './src/contexts/AuthContext';
import { configurationReady } from './src/config/firebase';
import { Page, styles } from './src/ui/kit';
import { Text } from 'react-native';
import { RootNavigator } from './src/navigation/RootNavigator';

export default function App() {
  if (!configurationReady)
    return (
      <SafeAreaProvider>
        <Page title="Configurar o Moradia">
          <Text style={styles.sub}>
            Preencha no arquivo .env a configuração Web do Firebase da equipe: API_KEY, AUTH_DOMAIN,
            PROJECT_ID e APP_ID. Mantenha EXPO_PUBLIC_USE_EMULATORS=false e reinicie o Expo.
            Consulte README.md. Nenhuma conta precisa ser recriada.
          </Text>
        </Page>
      </SafeAreaProvider>
    );
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar style="auto" />
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
