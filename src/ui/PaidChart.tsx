import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { Expense } from '@/types/expense';
import { HouseMember } from '@/types/house';
import { formatCurrency } from '@/utils/formatters';
import { Avatar, avatarColors } from './Avatar';

/**
 * Quem pagou este mês: uma barra por morador com o total das contas que ele pagou
 * e uma marca na parte que caberia a cada um. Os valores aparecem escritos e o
 * leitor de tela anuncia cada linha inteira.
 */
export function PaidChart({
  expenses,
  members,
  currentUserId,
}: {
  expenses: Expense[];
  members: HouseMember[];
  currentUserId?: string;
}) {
  const { colors, mode } = useTheme();
  // Contas excluídas não entram na divisão, a não ser que tenham pago algo no mês.
  const people = members.filter(
    (m) =>
      (m.activeAccount !== false && m.displayName !== 'Conta excluída') ||
      expenses.some((e) => e.recipientId === m.userId),
  );
  if (people.length === 0) return null;
  const paid = people.map((m) => ({
    member: m,
    cents: expenses
      .filter((e) => e.recipientId === m.userId)
      .reduce((sum, e) => sum + e.totalCents, 0),
  }));
  const total = paid.reduce((sum, p) => sum + p.cents, 0);
  const fair = Math.round(total / people.length);
  const scale = Math.max(fair, ...paid.map((p) => p.cents)) || 1;
  const label = (m: HouseMember) =>
    m.userId === currentUserId ? 'Você' : m.displayName.split(' ')[0];
  const zero = paid.filter((p) => p.cents === 0).map((p) => label(p.member));
  const note =
    zero.length === 0
      ? 'Todo mundo já pagou alguma conta este mês.'
      : zero.length === 1
        ? `${zero[0]} ainda não pagou nenhuma conta este mês.`
        : `${zero.slice(0, -1).join(', ')} e ${zero[zero.length - 1]} ainda não pagaram nenhuma conta este mês.`;

  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 14 }}>
      {paid.map(({ member, cents }) => {
        const [soft, strong] = avatarColors(member.userId);
        return (
          <View
            key={member.userId}
            accessible
            accessibilityLabel={`${label(member)}, pagou ${formatCurrency(cents)}. A parte de cada um é ${formatCurrency(fair)}.`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
          >
            <Avatar id={member.userId} name={member.displayName} size={32} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 15, color: colors.ink }}>{label(member)}</Text>
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: '600',
                    color: colors.ink,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {formatCurrency(cents)}
                </Text>
              </View>
              <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.border }}>
                <View
                  style={{
                    width: `${(cents / scale) * 100}%`,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: mode === 'dark' ? soft : strong,
                  }}
                />
                <View
                  style={{
                    position: 'absolute',
                    left: `${(fair / scale) * 100}%`,
                    top: -4,
                    width: 2,
                    height: 18,
                    borderRadius: 1,
                    backgroundColor: colors.ink,
                  }}
                />
              </View>
            </View>
          </View>
        );
      })}
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 2, height: 14, borderRadius: 1, backgroundColor: colors.ink }} />
          <Text style={{ fontSize: 13, color: colors.muted }}>
            Parte de cada um: {formatCurrency(fair)}
          </Text>
        </View>
        <Text style={{ fontSize: 13, lineHeight: 18, color: colors.muted }}>{note}</Text>
      </View>
    </View>
  );
}
