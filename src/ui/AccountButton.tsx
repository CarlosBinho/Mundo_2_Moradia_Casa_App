import React from 'react';
import { Pressable } from 'react-native';
import { NavigationProp, useNavigation } from '@react-navigation/native';
import { useAuth } from '@/contexts/AuthContext';
import type { MainRoutes } from '@/screens/Finance';
import { Avatar } from './Avatar';

/** Avatar no canto da barra: abre "Nossa casa" (moradores, convite e ajustes) de qualquer aba. */
export function AccountButton() {
  const { user } = useAuth();
  const navigation = useNavigation<NavigationProp<MainRoutes>>();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Minha casa, moradores e convite"
      onPress={() => navigation.navigate('House')}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <Avatar id={user?.uid ?? ''} name={user?.displayName ?? 'Você'} size={44} />
    </Pressable>
  );
}
