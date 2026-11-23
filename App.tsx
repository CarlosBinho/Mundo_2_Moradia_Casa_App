import React from 'react';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { AuthProvider } from './src/contexts/AuthContext';
import { ThemeProvider, useTheme } from './src/contexts/ThemeContext';
import { configurationReady } from './src/config/firebase';
import { Page } from './src/ui/kit';
import { Text } from 'react-native';
import { RootNavigator } from './src/navigation/RootNavigator';

function ConfigurationMissing() {
  const { styles } = useTheme();
  return (
    <Page title="Configurar o Moradia">
      <Text style={styles.sub}>
        Preencha no arquivo .env a configuração Web do Firebase da equipe: API_KEY, AUTH_DOMAIN,
        PROJECT_ID e APP_ID. Mantenha EXPO_PUBLIC_USE_EMULATORS=false e reinicie o Expo. Consulte
        README.md. Nenhuma conta precisa ser recriada.
      </Text>
    </Page>
  );
}

function ThemedApp() {
  const { mode, colors } = useTheme();
  const base = mode === 'dark' ? DarkTheme : DefaultTheme;
  // Mantém o fundo do navegador alinhado ao tema para evitar "flashes" nas transições.
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.bg,
      card: colors.surface,
      text: colors.ink,
      border: colors.border,
    },
  };
  return (
    <NavigationContainer theme={navigationTheme} navigationInChildEnabled>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>{configurationReady ? <ThemedApp /> : <ConfigurationMissing />}</ThemeProvider>
    </SafeAreaProvider>
  );
}
