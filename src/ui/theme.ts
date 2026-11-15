import { Platform, StyleSheet } from 'react-native';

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

// As cores ficam em palette.ts (iOS) e palette.android.ts (Material 3, Android).
// O Expo escolhe o arquivo certo para cada plataforma no build.
import { darkColors, lightColors } from './palette';
export { darkColors, lightColors };

/**
 * Fonte dos títulos e valores. No iOS usa a SF Pro Rounded, versão arredondada da fonte do
 * sistema (nada a baixar, respeita o tamanho de texto do aparelho). Nas outras plataformas
 * fica a fonte padrão do sistema.
 */
export const roundedFont = Platform.select({ ios: { fontFamily: 'ui-rounded' }, default: {} });

export function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.bg },
    content: {
      paddingHorizontal: 16,
      paddingTop: 4,
      gap: 16,
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      paddingBottom: 40,
    },
    // Título grande (Large Title) e subtítulo no tamanho de texto do sistema.
    title: {
      ...roundedFont,
      fontSize: 34,
      lineHeight: 41,
      fontWeight: '700',
      letterSpacing: 0.37,
      color: colors.ink,
    },
    sub: { fontSize: 15, lineHeight: 20, color: colors.muted },
    label: { fontSize: 13, lineHeight: 18, color: colors.label, marginBottom: 6, marginLeft: 4 },
    input: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      minHeight: 48,
      color: colors.ink,
      fontSize: 17,
    },
    // Botão principal em cápsula, com área de toque mínima de 44 pt.
    button: {
      backgroundColor: colors.primary,
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderRadius: 26,
      minHeight: 52,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: { color: colors.onPrimary, fontSize: 17, fontWeight: '600' },
    card: {
      padding: 16,
      borderRadius: 16,
      backgroundColor: colors.surface,
      gap: 8,
    },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    heading: { fontSize: 17, lineHeight: 22, fontWeight: '600', color: colors.ink },
    amount: {
      ...roundedFont,
      fontSize: 34,
      lineHeight: 41,
      fontWeight: '700',
      color: colors.amount,
      fontVariant: ['tabular-nums'],
    },
    error: { color: colors.danger, fontSize: 15, lineHeight: 20 },
    // Controle segmentado em cápsula.
    tabs: {
      flexDirection: 'row',
      gap: 2,
      backgroundColor: colors.border,
      padding: 2,
      borderRadius: 100,
    },
  });
}

export type ThemeStyles = ReturnType<typeof createStyles>;

export type Theme = { mode: ThemeMode; colors: ThemeColors; styles: ThemeStyles };

export const themes: Record<ThemeMode, Theme> = {
  light: { mode: 'light', colors: lightColors, styles: createStyles(lightColors) },
  dark: { mode: 'dark', colors: darkColors, styles: createStyles(darkColors) },
};
