import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DesignIcon, IconName } from './DesignIcon';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemePreference } from './theme';
export { useTheme };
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
      <DesignIcon name={icon} size={icon === 'back' || icon === 'next' ? 20 : 22} />
    </Pressable>
  );
}

export function Page({
  title,
  subtitle,
  children,
  back,
  actions,
  onRefresh,
  refreshing,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  back?: () => void;
  /** Botões no canto superior direito (ex.: + e avisos). */
  actions?: React.ReactNode;
  onRefresh?: () => Promise<void> | void;
  refreshing?: boolean;
}) {
  const { styles, colors } = useTheme();
  const [internalRefreshing, setInternalRefreshing] = useState(false);
  const handleRefresh = useCallback(async () => {
    if (!onRefresh) return;
    setInternalRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setInternalRefreshing(false);
    }
  }, [onRefresh]);
  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing ?? internalRefreshing}
                onRefresh={() => void handleRefresh()}
                tintColor={colors.primary}
                colors={[colors.primary]}
                progressBackgroundColor={colors.surface}
              />
            ) : undefined
          }
        >
          {/* Barra de navegação: voltar à esquerda e ações à direita, como no iOS. */}
          <View style={[styles.row, { minHeight: 52 }]}>
            {back ? <IconButton icon="back" label="Voltar" onPress={back} /> : <View />}
            {actions ? <View style={[styles.row, { gap: 10 }]}>{actions}</View> : null}
          </View>
          <View style={{ gap: 4, marginTop: -8 }}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            {subtitle && <Text style={styles.sub}>{subtitle}</Text>}
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
/** Seletor completo de aparência: claro, escuro ou seguir o sistema. */
export function ThemeSelector() {
  const { preference, setPreference, styles, colors } = useTheme();
  const options: { value: ThemePreference; label: string }[] = [
    { value: 'light', label: '☀️ Claro' },
    { value: 'dark', label: '🌙 Escuro' },
    { value: 'system', label: 'Sistema' },
  ];
  return (
    <View style={styles.tabs} accessibilityRole="radiogroup">
      {options.map((o) => {
        const selected = preference === o.value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => setPreference(o.value)}
            style={[
              { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
              selected && { backgroundColor: colors.surface },
            ]}
          >
            <Text style={[styles.heading, { fontSize: 13 }, selected && { color: colors.primary }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
export function Button({
  title,
  onPress,
  secondary = false,
  plain = false,
  disabled = false,
  danger = false,
  icon,
}: {
  title: string;
  onPress: () => void;
  /** Cápsula com fundo tingido, para a ação secundária. */
  secondary?: boolean;
  /** Só texto, sem fundo: ações de menor peso, como "Agora não". */
  plain?: boolean;
  disabled?: boolean;
  danger?: boolean;
  icon?: IconName;
}) {
  const { styles, colors } = useTheme();
  const textColor = danger
    ? plain
      ? colors.danger
      : colors.onDanger
    : secondary || plain
      ? colors.primary
      : colors.onPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { flexDirection: 'row', gap: 8 },
        secondary && { backgroundColor: colors.soft },
        plain && { backgroundColor: 'transparent', minHeight: 44, paddingVertical: 10 },
        danger && !plain && { backgroundColor: colors.danger },
        pressed && { opacity: 0.7 },
        disabled && { opacity: 0.5 },
      ]}
    >
      {icon && <DesignIcon name={icon} size={20} color={textColor} strokeWidth={2.2} />}
      <Text style={[styles.buttonText, { color: textColor }, plain && { fontWeight: '500' }]}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { styles, colors, mode } = useTheme();
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        keyboardAppearance={mode}
        {...props}
        style={[
          styles.input,
          props.editable === false && { backgroundColor: colors.soft },
          props.style,
        ]}
      />
    </View>
  );
}
export function Busy() {
  const { colors } = useTheme();
  return <ActivityIndicator accessibilityLabel="Carregando" color={colors.primary} />;
}
export function ErrorText({ message }: { message: string | null }) {
  const { styles } = useTheme();
  return message ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {message}
    </Text>
  ) : null;
}
