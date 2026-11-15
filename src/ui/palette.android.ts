import type { ThemeColors } from './theme';

// Paleta Material 3 (Android): esquema tonal gerado a partir do roxo da marca.
// Fundo em surfaceContainer, cartões em branco e roxo como primary.
// Todos os pares de texto/fundo passam no contraste mínimo 4,5:1 (WCAG AA).
export const lightColors: ThemeColors = {
  bg: '#f3edf7',
  surface: '#ffffff',
  ink: '#1d1b20',
  muted: '#49454f',
  label: '#49454f',
  primary: '#5d41b4',
  onPrimary: '#ffffff',
  border: '#cac4d0',
  soft: '#e8ddff',
  danger: '#b3261e',
  onDanger: '#ffffff',
  dangerSoft: '#f9dedc',
  amount: '#1d1b20',
  success: '#1e6b3a',
  warning: '#8f3000',
};

export const darkColors: ThemeColors = {
  bg: '#141218',
  surface: '#2b2930',
  ink: '#e6e0e9',
  muted: '#cac4d0',
  label: '#cac4d0',
  primary: '#cfbcff',
  onPrimary: '#381e72',
  border: '#49454f',
  soft: '#4f378b',
  danger: '#f2b8b5',
  onDanger: '#601410',
  dangerSoft: '#8c1d18',
  amount: '#e6e0e9',
  success: '#7ee2a0',
  warning: '#ffb27a',
};
