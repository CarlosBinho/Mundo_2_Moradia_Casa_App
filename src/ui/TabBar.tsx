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

/** Barra de abas flutuante em cápsula, no estilo do iOS 26. */
export function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors, mode } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        position: 'absolute',
        left: 20,
        right: 20,
        bottom: Math.max(insets.bottom - 8, 16),
        height: 62,
        flexDirection: 'row',
        padding: 4,
        borderRadius: 31,
        backgroundColor: mode === 'dark' ? 'rgba(37,37,40,0.96)' : 'rgba(255,255,255,0.96)',
        borderWidth: 1,
        borderColor: mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
        elevation: 8,
      }}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const label = descriptors[route.key].options.title ?? route.name;
        const color = focused ? colors.primary : colors.ink;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
            }}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              borderRadius: 27,
              backgroundColor: focused
                ? mode === 'dark'
                  ? 'rgba(185,164,255,0.16)'
                  : 'rgba(74,35,181,0.12)'
                : 'transparent',
            }}
          >
            <DesignIcon name={icons[route.name] ?? 'circle'} size={24} color={color} />
            <Text style={{ fontSize: 11, fontWeight: '600', color }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
