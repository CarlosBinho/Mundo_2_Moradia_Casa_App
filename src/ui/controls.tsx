import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { DesignIcon, IconName } from './DesignIcon';
import { useTheme } from '@/contexts/ThemeContext';

// Controles com aparência própria de cada plataforma. Este arquivo é o do iOS;
// controls.android.tsx tem as versões Material 3 com os mesmos nomes e props.

/** Botão redondo com ícone, usado na barra de navegação (voltar, +, avisos). */
export function IconButton({
  icon,
  label,
  onPress,
  size = 44,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
}) {
  const { colors, mode } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: mode === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <DesignIcon
        name={icon}
        size={icon === 'back' || icon === 'next' || icon === 'xmark' ? 20 : 22}
      />
    </Pressable>
  );
}

/** Botão de texto em cápsula da barra (ex.: Editar). `prominent` usa a cor do app. */
export function BarButton({
  title,
  onPress,
  prominent = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  prominent?: boolean;
  disabled?: boolean;
}) {
  const { colors, mode } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: 18,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: prominent ? colors.primary : colors.surface,
        borderWidth: prominent ? 0 : 1,
        borderColor: mode === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
        opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
      })}
    >
      <Text
        style={{
          fontSize: 17,
          fontWeight: prominent ? '600' : '500',
          color: prominent ? colors.onPrimary : colors.ink,
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}

/** Controle segmentado (UISegmentedControl): troca o conteúdo da mesma tela. */
export function Segmented({
  options,
  selected,
  onChange,
}: {
  options: string[];
  selected: number;
  onChange: (index: number) => void;
}) {
  const { styles, colors, mode } = useTheme();
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {options.map((label, i) => {
        const on = i === selected;
        return (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(i)}
            style={[
              {
                flex: 1,
                minHeight: 34,
                paddingHorizontal: 8,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 100,
              },
              on && {
                backgroundColor: mode === 'dark' ? '#5a5a5f' : colors.surface,
                shadowColor: '#000',
                shadowOpacity: 0.12,
                shadowRadius: 4,
                shadowOffset: { width: 0, height: 2 },
                elevation: 2,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{ fontSize: 14, fontWeight: on ? '600' : '500', color: colors.ink }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Escolha entre opções fixas (ex.: tema). No iOS é o mesmo controle segmentado. */
export const SegmentedButtons = Segmented;
