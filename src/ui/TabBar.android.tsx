import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DesignIcon, IconName } from './DesignIcon';
import { useTheme } from '@/contexts/ThemeContext';

const icons: Record<string, IconName> = {
  Home: 'house',
  Accounts: 'wallet',
  Tasks: 'check',
  Shopping: 'cart',
};

/**
 * Barra de navegação do Material 3 (Android): ocupa a largura toda, rótulos sempre
 * visíveis e um indicador em pílula atrás do ícone da aba ativa.
 * Mesmo nome da versão iOS para o navegador importar sem saber a plataforma.
 */
export function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors, mode } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: 'row',
        paddingTop: 12,
        paddingBottom: 16 + insets.bottom,
        backgroundColor: mode === 'dark' ? '#211f26' : colors.surface,
        elevation: 3,
      }}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const label = descriptors[route.key].options.title ?? route.name;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            android_ripple={{ color: colors.soft, borderless: true, radius: 40 }}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
            }}
            style={{ flex: 1, alignItems: 'center', gap: 4, minHeight: 48 }}
          >
            <View
              style={{
                width: 64,
                height: 32,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: focused ? colors.soft : 'transparent',
              }}
            >
              <DesignIcon
                name={icons[route.name] ?? 'circle'}
                size={24}
                color={focused ? colors.ink : colors.muted}
              />
            </View>
            <Text
              style={{
                fontSize: 12,
                fontWeight: focused ? '700' : '500',
                color: focused ? colors.ink : colors.muted,
              }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
