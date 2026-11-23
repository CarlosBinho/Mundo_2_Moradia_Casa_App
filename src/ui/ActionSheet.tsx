import React, { useCallback } from 'react';
import { ActionSheetIOS } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';

export type ActionOption = { label: string; destructive?: boolean; onPress: () => void };
export type ShowActions = (o: {
  title?: string;
  message?: string;
  options: ActionOption[];
}) => void;

/**
 * Menu de ações do sistema (UIActionSheet no iOS). A versão Android fica em
 * ActionSheet.android.tsx, com a folha inferior do Material 3.
 * Uso: const [showActions, actionSheet] = useActionSheet(); e renderize {actionSheet}.
 */
export function useActionSheet(): [ShowActions, React.ReactNode] {
  const { colors, mode } = useTheme();
  const show = useCallback<ShowActions>(
    ({ title, message, options }) => {
      const destructive = options.map((o, i) => (o.destructive ? i : -1)).filter((i) => i >= 0);
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title,
          message,
          options: [...options.map((o) => o.label), 'Cancelar'],
          cancelButtonIndex: options.length,
          destructiveButtonIndex: destructive,
          tintColor: colors.primary,
          userInterfaceStyle: mode,
        },
        (index) => {
          if (index < options.length) options[index].onPress();
        },
      );
    },
    [colors.primary, mode],
  );
  return [show, null];
}
