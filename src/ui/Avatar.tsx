import React from 'react';
import { SvgXml } from 'react-native-svg';

// Combinações de fundo e silhueta da marca (lilás, verde e laranja).
const palettes: [string, string][] = [
  ['#E3DAFA', '#5B3BC4'],
  ['#D3EBDD', '#1E6B3A'],
  ['#FFE0C7', '#A24A0E'],
  ['#D8E6FA', '#1F4E8C'],
];

type Hair = 'long' | 'short' | 'bun';
const hairs: Hair[] = ['long', 'short', 'bun'];

function hash(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function hairPath(hair: Hair, color: string) {
  switch (hair) {
    case 'long':
      return `<path d="M13 21c0-8 5-12 11-12s11 4 11 12v9h-4v-8c-2-1-4-4-5-6-3 3-6 5-9 6v8h-4z" fill="${color}"/>`;
    case 'bun':
      return `<circle cx="24" cy="7.5" r="4" fill="${color}"/><path d="M15 20c0-6 4-9.5 9-9.5s9 3.5 9 9.5c-2-2.5-5-3.5-9-3.5s-7 1-9 3.5z" fill="${color}"/>`;
    default:
      return `<path d="M15 19c0-6 4-10 9-10s9 4 9 10c-2-3-5-4-9-4s-7 1-9 4z" fill="${color}"/>`;
  }
}

/**
 * Avatar ilustrado do morador. A cor e o penteado vêm do id da pessoa, então cada
 * morador mantém sempre o mesmo avatar em todas as telas.
 */
/** Cores do avatar de um morador: [fundo claro, cor forte]. */
export function avatarColors(id: string): [string, string] {
  return palettes[hash(id) % palettes.length];
}

export function Avatar({ id, name, size = 40 }: { id: string; name: string; size?: number }) {
  const h = hash(id);
  const [bg, fg] = avatarColors(id);
  const hair = hairs[Math.floor(h / palettes.length) % hairs.length];
  const xml =
    `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">` +
    `<defs><clipPath id="c"><circle cx="24" cy="24" r="24"/></clipPath></defs>` +
    `<g clip-path="url(#c)"><rect width="48" height="48" fill="${bg}"/>` +
    `<path d="M8 48c1.5-9 8-14 16-14s14.5 5 16 14z" fill="${fg}" opacity="0.85"/>` +
    `<circle cx="24" cy="22" r="9" fill="${fg}" opacity="0.55"/>${hairPath(hair, fg)}</g></svg>`;
  return (
    <SvgXml
      xml={xml}
      width={size}
      height={size}
      accessible
      accessibilityRole="image"
      accessibilityLabel={name}
    />
  );
}
