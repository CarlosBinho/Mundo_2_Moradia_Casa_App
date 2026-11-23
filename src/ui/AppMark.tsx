import React from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

const xml =
  '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
  '<rect width="100" height="100" rx="22" fill="#4A23B5"/>' +
  '<path d="M20 49 L50 23 L80 49" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<rect x="28" y="52" width="13" height="27" rx="4" fill="#B9A4FF"/>' +
  '<rect x="43.5" y="52" width="13" height="27" rx="4" fill="#5FD08A"/>' +
  '<rect x="59" y="52" width="13" height="27" rx="4" fill="#FFA45C"/></svg>';

/** Marca do Moradia (mesmo desenho do ícone do app). */
export function AppMark({ size = 80 }: { size?: number }) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Moradia"
      style={{
        width: size,
        height: size,
        shadowColor: '#4A23B5',
        shadowOpacity: 0.3,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 6,
        borderRadius: size * 0.22,
        // A sombra do Android (elevation) precisa de fundo para aparecer.
        backgroundColor: '#4A23B5',
      }}
    >
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}
