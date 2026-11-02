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
import { DesignIcon } from './DesignIcon';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemePreference } from './theme';
export { useTheme };
export function Page({
  title,
  subtitle,
  children,
  back,
  onRefresh,
  refreshing,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  back?: () => void;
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
    <SafeAreaView style={styles.page}>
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
          {back ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              onPress={back}
              style={{
                minHeight: 44,
                minWidth: 44,
                flexDirection: 'row',
                alignItems: 'center',
                alignSelf: 'flex-start',
                gap: 8,
              }}
            >
              <DesignIcon name="back" />
              <Text style={styles.label}>Voltar</Text>
            </Pressable>
          ) : (
            <View style={[styles.row, { justifyContent: 'flex-start' }]}>
              <DesignIcon name="brand" />
              <Text style={styles.heading}>moradia</Text>
            </View>
          )}
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {subtitle && <Text style={styles.sub}>{subtitle}</Text>}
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
  disabled = false,
  danger = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  const { styles, colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        secondary && { backgroundColor: colors.soft },
        danger && { backgroundColor: colors.danger },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          secondary && { color: colors.primary },
          danger && { color: colors.onDanger },
        ]}
      >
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
