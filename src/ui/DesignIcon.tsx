import React from 'react';
import { SvgXml } from 'react-native-svg';
import { View } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';

// Ícones em traço no estilo dos SF Symbols, desenhados localmente (sem fetch de file:// no Android).
const paths = {
  house:
    '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  wallet:
    '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18"/><path d="M7 15h3"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16 9.8"/>',
  cart: '<path d="M3 4h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.1"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  dropdown: '<path d="m8 9 4-4 4 4M8 15l4 4 4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  people:
    '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.3-.3 4 1.2 4.5 4"/>',
  key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M21 12v2"/>',
  envelope: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  repeat:
    '<path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13"/><path d="M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/>',
  trash:
    '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  message: '<path d="M20 12a8 8 0 0 1-11.7 7.1L4 20l1-4A8 8 0 1 1 20 12z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/>',
  alert: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  wifiOff:
    '<path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0"/><path d="M12 19v.01"/><path d="M3 3l18 18"/>',
  circle: '<circle cx="12" cy="12" r="9"/>',
  checkmark: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  xmark: '<path d="M6 6l12 12M18 6 6 18"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  more: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>',
  arrowBack: '<path d="M20 12H5M11 5l-7 7 7 7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
} as const;

export type IconName = keyof typeof paths | 'brand';

const defaultSizes: Partial<Record<IconName, number>> = { back: 22, next: 14, dropdown: 14 };

export function DesignIcon({
  name,
  size,
  color,
  strokeWidth,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const { colors } = useTheme();
  if (name === 'brand') {
    // Ícone do app: casa branca sobre o roxo de destaque.
    const s = size ?? 29;
    const xml = `<svg width="${s}" height="${s}" viewBox="0 0 29 29" xmlns="http://www.w3.org/2000/svg"><rect width="29" height="29" rx="7" fill="${colors.primary}"/><g transform="translate(4.5 4.5) scale(0.833)" fill="none" stroke="${colors.onPrimary}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths.house}</g></svg>`;
    return (
      <View style={{ width: s, height: s }} accessibilityElementsHidden>
        <SvgXml xml={xml} width={s} height={s} />
      </View>
    );
  }
  const s = size ?? defaultSizes[name] ?? 22;
  const stroke = color ?? (name === 'next' ? colors.muted : colors.ink);
  const sw = strokeWidth ?? (name === 'next' || name === 'back' ? 2.4 : 1.9);
  const xml = `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
  return (
    <View style={{ width: s, height: s }} accessibilityElementsHidden>
      <SvgXml xml={xml} width={s} height={s} />
    </View>
  );
}
