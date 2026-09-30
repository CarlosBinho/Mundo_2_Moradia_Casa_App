import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DesignIcon } from './DesignIcon';
export const colors = {
  bg: '#fdfcfb',
  ink: '#24202d',
  muted: '#72697d',
  primary: '#6842c2',
  border: '#e5dceb',
  soft: '#f0ebf5',
  danger: '#ad2844',
};
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  content: {
    padding: 24,
    gap: 16,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingBottom: 40,
  },
  title: { fontSize: 29, fontWeight: '700', letterSpacing: -1, color: colors.ink },
  sub: { fontSize: 13, lineHeight: 21, color: colors.muted },
  label: { fontSize: 13, color: '#615b69', marginBottom: 8 },
  input: {
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 14,
    minHeight: 48,
    color: colors.ink,
    fontSize: 15,
  },
  button: {
    backgroundColor: colors.primary,
    padding: 15,
    borderRadius: 11,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: 'white', fontSize: 14, fontWeight: '600' },
  card: {
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: 'white',
    gap: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  heading: { fontSize: 17, fontWeight: '600', color: colors.ink },
  amount: { fontSize: 30, fontWeight: '600', color: '#493253' },
  error: { color: colors.danger, fontSize: 14, lineHeight: 21 },
  tabs: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: colors.soft,
    padding: 4,
    borderRadius: 11,
  },
});
export function Page({
  title,
  subtitle,
  children,
  back,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  back?: () => void;
}) {
  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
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
      <Text style={[styles.buttonText, secondary && { color: colors.primary }]}>{title}</Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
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
  return <ActivityIndicator accessibilityLabel="Carregando" color={colors.primary} />;
}
export function ErrorText({ message }: { message: string | null }) {
  return message ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {message}
    </Text>
  ) : null;
}
