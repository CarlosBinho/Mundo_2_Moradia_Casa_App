import React from 'react';
import { SvgXml } from 'react-native-svg';
import { View } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
// SVGs locais: renderização direta, sem fetch de file:// no Android.
const sources = {
  brand:
    '<svg preserveAspectRatio="none" overflow="visible" style="display: block;" width="29" height="29" viewBox="0 0 29 29" fill="none" xmlns="http://www.w3.org/2000/svg">\n<g id="Icon">\n<path d="M0 8C0 3.58172 3.58172 0 8 0H21C25.4183 0 29 3.58172 29 8V21C29 25.4183 25.4183 29 21 29H8C3.58172 29 0 25.4183 0 21V8Z" fill="#EEE6FA"/>\n<path id="Vector" d="M6.625 12.75L14.5 6.625L22.375 12.75V21.5C22.375 21.7321 22.2828 21.9546 22.1187 22.1187C21.9546 22.2828 21.7321 22.375 21.5 22.375H7.5C7.26794 22.375 7.04538 22.2828 6.88128 22.1187C6.71719 21.9546 6.625 21.7321 6.625 21.5V12.75Z" stroke="#6842C2" stroke-width="1.3125" stroke-linecap="round" stroke-linejoin="round"/>\n<path id="Vector_2" d="M11.875 22.375V15.375H17.125V22.375" stroke="#6842C2" stroke-width="1.3125" stroke-linecap="round" stroke-linejoin="round"/>\n</g>\n</svg>\n',
  back: '<svg preserveAspectRatio="none" overflow="visible" style="display: block;" width="21" height="21" viewBox="0 0 21 21" fill="none" xmlns="http://www.w3.org/2000/svg">\n<g id="Icon">\n<path id="Vector" d="M12.25 4.375L6.125 10.5L12.25 16.625" stroke="#56515F" stroke-width="1.3125" stroke-linecap="round" stroke-linejoin="round"/>\n</g>\n</svg>\n',
  next: '<svg preserveAspectRatio="none" overflow="visible" style="display: block;" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">\n<g id="Icon">\n<path id="Vector" d="M6 3.33333L10.6667 8L6 12.6667" stroke="#9C85A8" stroke-linecap="round" stroke-linejoin="round"/>\n</g>\n</svg>\n',
  dropdown:
    '<svg preserveAspectRatio="none" overflow="visible" style="display: block;" width="10" height="6" viewBox="0 0 10 6" fill="none" xmlns="http://www.w3.org/2000/svg">\n<g id="Icon">\n<path id="Vector" d="M1 1L5 5L9 1" stroke="#574164" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>\n</g>\n</svg>\n',
} as const;
const sizes = { brand: [29, 29], back: [21, 21], next: [16, 16], dropdown: [10, 6] };
// No modo noturno, troca as cores do Figma por tons legíveis sobre fundo escuro.
const darkSwaps: [string, string][] = [
  ['#EEE6FA', '#2E2440'],
  ['#6842C2', '#B49CF5'],
  ['#56515F', '#C3BAD0'],
  ['#9C85A8', '#A89FB4'],
  ['#574164', '#C3BAD0'],
];
const darkSources = Object.fromEntries(
  Object.entries(sources).map(([k, xml]) => [
    k,
    darkSwaps.reduce<string>((s, [from, to]) => s.split(from).join(to), xml),
  ]),
) as Record<keyof typeof sources, string>;
export function DesignIcon({ name }: { name: keyof typeof sources }) {
  const { mode } = useTheme();
  const [width, height] = sizes[name];
  const xml = mode === 'dark' ? darkSources[name] : sources[name];
  return (
    <View style={{ width, height }} accessibilityElementsHidden>
      <SvgXml xml={xml} width={width} height={height} />
    </View>
  );
}
