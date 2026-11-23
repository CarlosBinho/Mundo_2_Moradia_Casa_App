import type { ThemeColors } from './theme';

// Paleta no padrão iOS (HIG): fundo agrupado, superfícies brancas e roxo como cor de destaque.
// Todos os pares de texto/fundo passam no contraste mínimo 4,5:1 (WCAG AA).
export const lightColors: ThemeColors = {
  bg: '#ececf1',
  surface: '#ffffff',
  ink: '#111113',
  muted: '#4a4a50',
  label: '#4a4a50',
  primary: '#4a23b5',
  onPrimary: '#ffffff',
  border: '#d6d6dc',
  soft: '#e3dafa',
  danger: '#b00017',
  onDanger: '#ffffff',
  dangerSoft: '#ffdde0',
  amount: '#111113',
  success: '#1a7a37',
  warning: '#8f3000',
};

export const darkColors: ThemeColors = {
  bg: '#000000',
  surface: '#1c1c1e',
  ink: '#ffffff',
  muted: '#aeaeb2',
  label: '#aeaeb2',
  primary: '#b9a4ff',
  onPrimary: '#1a1033',
  border: '#38383a',
  soft: '#2d2350',
  danger: '#ff8f99',
  onDanger: '#2a0d14',
  dangerSoft: '#3c151a',
  amount: '#ffffff',
  success: '#7ee2a0',
  warning: '#ffb27a',
};
