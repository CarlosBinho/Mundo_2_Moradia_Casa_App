import React, { useCallback, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/contexts/ThemeContext';

export type ActionOption = { label: string; destructive?: boolean; onPress: () => void };
export type ShowActions = (o: {
  title?: string;
  message?: string;
  options: ActionOption[];
}) => void;

type Request = { title?: string; message?: string; options: ActionOption[] };

/** Folha inferior modal do Material 3 com a lista de ações (mesma API da versão iOS). */
export function useActionSheet(): [ShowActions, React.ReactNode] {
  const { colors, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const [request, setRequest] = useState<Request | null>(null);
  const show = useCallback<ShowActions>((r) => setRequest(r), []);
  const close = () => setRequest(null);
  const element = (
    <Modal
      visible={!!request}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={close}
    >
      <Pressable
        accessibilityLabel="Fechar"
        onPress={close}
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.32)' }}
      />
      <View
        style={{
          backgroundColor: mode === 'dark' ? '#211f26' : '#f7f2fa',
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          paddingTop: 10,
          paddingBottom: 12 + insets.bottom,
        }}
      >
        <View
          style={{
            alignSelf: 'center',
            width: 32,
            height: 4,
            borderRadius: 2,
            backgroundColor: colors.muted,
            opacity: 0.4,
            marginBottom: 12,
          }}
        />
        {(request?.title || request?.message) && (
          <View style={{ paddingHorizontal: 24, paddingBottom: 8, gap: 2 }}>
            {request?.title && (
              <Text style={{ fontSize: 16, fontWeight: '600', color: colors.ink }}>
                {request.title}
              </Text>
            )}
            {request?.message && (
              <Text style={{ fontSize: 14, color: colors.muted }}>{request.message}</Text>
            )}
          </View>
        )}
        {request?.options.map((o) => (
          <Pressable
            key={o.label}
            accessibilityRole="button"
            android_ripple={{ color: colors.soft }}
            onPress={() => {
              close();
              o.onPress();
            }}
            style={{ minHeight: 56, paddingHorizontal: 24, justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 16, color: o.destructive ? colors.danger : colors.ink }}>
              {o.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </Modal>
  );
  return [show, element];
}
