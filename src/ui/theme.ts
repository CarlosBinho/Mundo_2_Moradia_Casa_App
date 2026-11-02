import { StyleSheet } from 'react-native';

export type ThemeMode = 'light' | 'dark';
/** Preferência escolhida pelo usuário. 'system' segue a configuração do aparelho. */
export type ThemePreference = ThemeMode | 'system';

export type ThemeColors = {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  label: string;
  primary: string;
  onPrimary: string;
  border: string;
  soft: string;
  danger: string;
  onDanger: string;
  dangerSoft: string;
  amount: string;
  success: string;
  warning: string;
};

export const lightColors: ThemeColors = {
  bg: '#fdfcfb',
  surface: '#ffffff',
  ink: '#24202d',
  muted: '#72697d',
  label: '#615b69',
  primary: '#6842c2',
  onPrimary: '#ffffff',
  border: '#e5dceb',
  soft: '#f0ebf5',
  danger: '#ad2844',
  onDanger: '#ffffff',
  dangerSoft: '#fdf8f8',
  amount: '#493253',
  success: '#2d8a4e',
  warning: '#c97800',
};

export const darkColors: ThemeColors = {
  bg: '#14111a',
  surface: '#1f1a27',
  ink: '#efeaf5',
  muted: '#a89fb4',
  label: '#c3bad0',
  primary: '#b49cf5',
  onPrimary: '#1d1430',
  border: '#352d40',
  soft: '#2a2334',
  danger: '#f0788f',
  onDanger: '#2a0d14',
  dangerSoft: '#2d1a20',
  amount: '#e3d4f0',
  success: '#5fcf8a',
  warning: '#f0b34d',
};

export function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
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
    label: { fontSize: 13, color: colors.label, marginBottom: 8 },
    input: {
      backgroundColor: colors.surface,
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
    buttonText: { color: colors.onPrimary, fontSize: 14, fontWeight: '600' },
    card: {
      padding: 18,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 13,
      backgroundColor: colors.surface,
      gap: 8,
    },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    heading: { fontSize: 17, fontWeight: '600', color: colors.ink },
    amount: { fontSize: 30, fontWeight: '600', color: colors.amount },
    error: { color: colors.danger, fontSize: 14, lineHeight: 21 },
    tabs: {
      flexDirection: 'row',
      gap: 6,
      backgroundColor: colors.soft,
      padding: 4,
      borderRadius: 11,
    },
  });
}

export type ThemeStyles = ReturnType<typeof createStyles>;

export type Theme = { mode: ThemeMode; colors: ThemeColors; styles: ThemeStyles };

export const themes: Record<ThemeMode, Theme> = {
  light: { mode: 'light', colors: lightColors, styles: createStyles(lightColors) },
  dark: { mode: 'dark', colors: darkColors, styles: createStyles(darkColors) },
};
