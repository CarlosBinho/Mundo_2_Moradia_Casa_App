import React from 'react';
import { Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useTheme } from '@/contexts/ThemeContext';
import { roundedFont } from './theme';

const LILAC = '#B9A4FF';
const GREEN = '#5FD08A';
const ORANGE = '#FFA45C';

export type Illustration = 'contas' | 'pago' | 'tarefas' | 'compras';

type Palette = { soft: string; card: string; line: string; accent: string };

const drawings: Record<Illustration, (c: Palette) => string> = {
  // Nenhuma despesa: recibo limpo e moedas.
  contas: (c) =>
    `<rect x="72" y="28" width="66" height="86" rx="10" fill="${c.card}" stroke="${c.line}" stroke-width="2"/>` +
    `<path d="M86 50h38M86 64h28M86 78h34" stroke="${c.line}" stroke-width="5" stroke-linecap="round"/>` +
    `<circle cx="146" cy="104" r="17" fill="${ORANGE}"/><circle cx="146" cy="104" r="10" fill="none" stroke="#FFFFFF" stroke-width="3"/>` +
    `<circle cx="68" cy="108" r="13" fill="${GREEN}"/><path d="M62 108l4 4 8-8" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M160 40l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="${c.accent}"/>`,
  // Tudo pago: três moedas com check.
  pago: (c) =>
    [
      [74, LILAC],
      [110, GREEN],
      [146, ORANGE],
    ]
      .map(
        ([x, col]) =>
          `<circle cx="${x}" cy="86" r="22" fill="${col}"/><circle cx="${x}" cy="86" r="13" fill="none" stroke="#FFFFFF" stroke-width="3"/>`,
      )
      .join('') +
    `<circle cx="110" cy="40" r="14" fill="${c.accent}"/>` +
    `<path d="M104 40l4 4 8-8" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  // Tudo em dia: casa com selo de concluído.
  tarefas: (c) =>
    `<path d="M66 72 L110 38 L154 72" fill="none" stroke="${c.accent}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<rect x="78" y="72" width="64" height="48" rx="8" fill="${c.card}" stroke="${c.line}" stroke-width="2"/>` +
    `<rect x="102" y="92" width="16" height="28" rx="4" fill="${LILAC}"/>` +
    `<circle cx="150" cy="104" r="18" fill="${GREEN}"/><path d="M141 104l6 6 12-12" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M58 112c6-14 14-18 22-18-2 10-10 18-22 18z" fill="${GREEN}"/>`,
  // Lista em dia: sacola com check.
  compras: (c) =>
    `<path d="M78 56h64l-6 62a6 6 0 0 1-6 5h-40a6 6 0 0 1-6-5z" fill="${c.card}" stroke="${c.line}" stroke-width="2"/>` +
    `<path d="M94 58v-8a16 16 0 0 1 32 0v8" fill="none" stroke="${c.accent}" stroke-width="5" stroke-linecap="round"/>` +
    `<circle cx="110" cy="92" r="17" fill="${GREEN}"/><path d="M102 92l6 6 11-11" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="58" cy="60" r="8" fill="${ORANGE}"/><circle cx="164" cy="112" r="6" fill="${LILAC}"/>`,
};

/**
 * Estado vazio com ilustração da marca, título e texto curto, no mesmo arranjo do
 * ContentUnavailableView do iOS. A ação (quando houver) vem como filho.
 */
export function EmptyState({
  illustration,
  title,
  message,
  children,
}: {
  illustration: Illustration;
  title: string;
  message: string;
  children?: React.ReactNode;
}) {
  const { colors, styles } = useTheme();
  const palette: Palette = {
    soft: colors.soft,
    card: colors.surface,
    line: colors.border,
    accent: colors.primary,
  };
  const xml =
    `<svg viewBox="0 0 220 150" xmlns="http://www.w3.org/2000/svg">` +
    `<ellipse cx="110" cy="80" rx="96" ry="62" fill="${palette.soft}"/>` +
    drawings[illustration](palette) +
    `</svg>`;
  return (
    <View style={{ alignItems: 'center', paddingVertical: 24, paddingHorizontal: 16, gap: 6 }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <SvgXml xml={xml} width={220} height={150} />
      </View>
      <Text
        accessibilityRole="header"
        style={[
          styles.heading,
          roundedFont,
          { fontSize: 22, lineHeight: 28, fontWeight: '700', textAlign: 'center', marginTop: 8 },
        ]}
      >
        {title}
      </Text>
      <Text style={[styles.sub, { textAlign: 'center', maxWidth: 320 }]}>{message}</Text>
      {children ? <View style={{ alignSelf: 'stretch', marginTop: 14 }}>{children}</View> : null}
    </View>
  );
}
