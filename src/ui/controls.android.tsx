import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { DesignIcon, IconName } from './DesignIcon';
import { useTheme } from '@/contexts/ThemeContext';

// Versões Material 3 (Android) dos controles de controls.tsx: mesmos nomes e props.

/**
 * Botão de ícone padrão do Material 3: sem contorno, área de toque de 48 dp e ripple.
 * O "voltar" da barra vira a seta do Android.
 */
export function IconButton({
  icon,
  label,
  onPress,
  size = 48,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
}) {
  const { colors } = useTheme();
  const name: IconName = icon === 'back' && label === 'Voltar' ? 'arrowBack' : icon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{ color: colors.soft, borderless: true, radius: 24 }}
      hitSlop={size < 48 ? (48 - size) / 2 : 0}
      style={{
        width: Math.max(size, 48),
        height: Math.max(size, 48),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <DesignIcon name={name} size={24} color={colors.ink} />
    </Pressable>
  );
}

/** Botão da barra: preenchido (ação principal) ou de texto, com 40 dp de altura. */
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
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ minHeight: 48, justifyContent: 'center', opacity: disabled ? 0.38 : 1 }}
    >
      <View
        style={{
          height: 40,
          paddingHorizontal: prominent ? 24 : 12,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: prominent ? colors.primary : 'transparent',
        }}
      >
        <Text
          style={{
            fontSize: 14,
            fontWeight: '600',
            letterSpacing: 0.1,
            color: prominent ? colors.onPrimary : colors.primary,
          }}
        >
          {title}
        </Text>
      </View>
    </Pressable>
  );
}

/** Abas primárias do Material 3: rótulos em linha com indicador sob a aba ativa. */
export function Segmented({
  options,
  selected,
  onChange,
}: {
  options: string[];
  selected: number;
  onChange: (index: number) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        marginHorizontal: -16,
      }}
    >
      {options.map((label, i) => {
        const on = i === selected;
        return (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            android_ripple={{ color: colors.soft }}
            onPress={() => onChange(i)}
            style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'flex-end' }}
          >
            <View style={{ alignItems: 'center' }}>
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 14,
                  fontWeight: '600',
                  color: on ? colors.primary : colors.muted,
                  paddingHorizontal: 8,
                  paddingBottom: 12,
                }}
              >
                {label}
              </Text>
              <View
                style={{
                  height: 3,
                  alignSelf: 'stretch',
                  borderTopLeftRadius: 3,
                  borderTopRightRadius: 3,
                  backgroundColor: on ? colors.primary : 'transparent',
                }}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Botões segmentados do Material 3: escolha entre opções fixas (ex.: tema). */
export function SegmentedButtons({
  options,
  selected,
  onChange,
}: {
  options: string[];
  selected: number;
  onChange: (index: number) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        flexDirection: 'row',
        borderWidth: 1,
        borderColor: colors.muted,
        borderRadius: 20,
        overflow: 'hidden',
      }}
    >
      {options.map((label, i) => {
        const on = i === selected;
        return (
          <Pressable
            key={label}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            android_ripple={{ color: colors.soft }}
            onPress={() => onChange(i)}
            style={{
              flex: 1,
              minHeight: 48,
              flexDirection: 'row',
              gap: 6,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? colors.soft : 'transparent',
              borderLeftWidth: i === 0 ? 0 : 1,
              borderLeftColor: colors.muted,
            }}
          >
            {on && <DesignIcon name="checkmark" size={18} color={colors.ink} strokeWidth={2.4} />}
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
