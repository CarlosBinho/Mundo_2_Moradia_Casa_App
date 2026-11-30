import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { DesignIcon, IconName } from './DesignIcon';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemePreference } from './theme';
import { BarButton, IconButton, Segmented, SegmentedButtons } from './controls';
export { BarButton, IconButton, Segmented };
export { useTheme };

/** Indica que a tela está dentro das abas, para reservar espaço à barra flutuante. */
export const TabInsetContext = React.createContext(false);
/** Barra de uma folha (sheet): fechar ou voltar à esquerda, título no centro e ação principal à direita. */
export type SheetBar = {
  onClose: () => void;
  /** 'back' quando a folha está num segundo passo (ex.: conferir). */
  closeIcon?: 'xmark' | 'back';
  /** Ação principal à direita. Sem ação, a barra mostra só o fechar e o título. */
  action?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
};

export function Page({
  title,
  subtitle,
  children,
  back,
  actions,
  onRefresh,
  refreshing,
  sheet,
  hero,
  add,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  back?: () => void;
  /** Botões no canto superior direito (ex.: + e avisos). */
  actions?: React.ReactNode;
  onRefresh?: () => Promise<void> | void;
  refreshing?: boolean;
  /** Mostra a barra de folha (iOS 26) no lugar do título grande. */
  sheet?: SheetBar;
  /** Conteúdo acima do título (ex.: a marca na tela de boas-vindas). */
  hero?: React.ReactNode;
  /**
   * Ação principal de criar (ex.: Nova despesa). No iOS vira o botão + da barra;
   * no Android vira o botão flutuante (FAB) do Material 3.
   */
  add?: { label: string; onPress: () => void };
}) {
  const { styles, colors } = useTheme();
  const inTabs = React.useContext(TabInsetContext);
  const insets = useSafeAreaInsets();
  const android = Platform.OS === 'android';
  const barActions =
    add && !android ? (
      <>
        <IconButton icon="plus" label={add.label} onPress={add.onPress} />
        {actions}
      </>
    ) : (
      actions
    );
  const [internalRefreshing, setInternalRefreshing] = useState(false);
  const handleRefresh = useCallback(async () => {
    if (!onRefresh) return;
    setInternalRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setInternalRefreshing(false);
    }
  }, [onRefresh]);
  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            inTabs && { paddingBottom: 120 },
            add && android && { paddingBottom: inTabs ? 200 : 104 },
          ]}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing ?? internalRefreshing}
                onRefresh={() => void handleRefresh()}
                tintColor={colors.primary}
                colors={[colors.primary]}
                progressBackgroundColor={colors.surface}
              />
            ) : undefined
          }
        >
          {sheet ? (
            <SheetHeader title={title} subtitle={subtitle} sheet={sheet} />
          ) : (
            <>
              {/* Barra de navegação: voltar à esquerda e ações à direita, como no iOS. */}
              <View style={[styles.row, { minHeight: 52 }]}>
                {back ? <IconButton icon="back" label="Voltar" onPress={back} /> : <View />}
                {barActions ? <View style={[styles.row, { gap: 10 }]}>{barActions}</View> : null}
              </View>
              {hero}
              <View style={{ gap: 4, marginTop: -8 }}>
                <Text accessibilityRole="header" style={styles.title}>
                  {title}
                </Text>
                {subtitle && <Text style={styles.sub}>{subtitle}</Text>}
              </View>
            </>
          )}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
      {add && android ? (
        <Fab
          label={add.label}
          onPress={add.onPress}
          bottom={(inTabs ? 80 + insets.bottom : insets.bottom) + 16}
        />
      ) : null}
    </SafeAreaView>
  );
}
/** Barra de folha: fechar/voltar, título e ação principal; subtítulo logo abaixo. */
function SheetHeader({
  title,
  subtitle,
  sheet,
}: {
  title: string;
  subtitle?: string;
  sheet: SheetBar;
}) {
  const { styles } = useTheme();
  return (
    <>
      <View style={[styles.row, { minHeight: 60 }]}>
        <IconButton
          icon={sheet.closeIcon ?? 'xmark'}
          label={sheet.closeIcon === 'back' ? 'Voltar' : 'Fechar'}
          onPress={sheet.onClose}
        />
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[
            styles.heading,
            // Android (diálogo em tela cheia): título alinhado ao início, junto do X.
            {
              flex: 1,
              textAlign: Platform.OS === 'android' ? 'left' : 'center',
              fontSize: Platform.OS === 'android' ? 20 : 17,
            },
          ]}
        >
          {title}
        </Text>
        {sheet.action && sheet.onAction ? (
          <BarButton
            title={sheet.action}
            // iOS 26: cápsula na cor do app. Android: botão de texto do diálogo em tela cheia.
            prominent={Platform.OS !== 'android'}
            disabled={sheet.actionDisabled}
            onPress={sheet.onAction}
          />
        ) : (
          // Mantém o título centralizado quando não há ação.
          <View style={{ width: 44 }} />
        )}
      </View>
      {subtitle && <Text style={[styles.sub, { marginTop: -8 }]}>{subtitle}</Text>}
    </>
  );
}

/**
 * Folha (sheet) que sobe sobre a tela atual, para criar ou editar algo sem sair dela.
 * iOS: folha nativa (pageSheet), que fecha também ao arrastar para baixo.
 * Android: diálogo em tela cheia do Material 3, que fecha com o voltar do sistema.
 * O erro fica dentro da folha, junto do formulário.
 */
export function Sheet({
  visible,
  title,
  subtitle,
  error,
  children,
  ...bar
}: SheetBar & {
  visible: boolean;
  title: string;
  subtitle?: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  const { styles } = useTheme();
  const ios = Platform.OS === 'ios';
  // No navegador, um SafeAreaProvider novo dentro do Modal mede a folha antes de ela ter
  // tamanho e calcula a margem de baixo como a altura da tela inteira: o conteúdo some e
  // fica só o fundo (tela preta no tema escuro). Na web as margens seguras vêm do app.
  const Insets = Platform.OS === 'web' ? React.Fragment : SafeAreaProvider;
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={ios ? 'pageSheet' : 'fullScreen'}
      // Android: desenha sob a barra de status e deixa o SafeArea cuidar do espaço.
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={bar.onClose}
    >
      <Insets>
        <SafeAreaView
          style={styles.page}
          edges={ios ? ['left', 'right', 'bottom'] : ['top', 'left', 'right', 'bottom']}
        >
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={ios ? 'padding' : undefined}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[styles.content, { paddingTop: ios ? 12 : 4 }]}
            >
              <SheetHeader title={title} subtitle={subtitle} sheet={bar} />
              <ErrorText message={error ?? null} />
              {children}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Insets>
    </Modal>
  );
}
/** Botão flutuante estendido do Material 3 (só Android). */
function Fab({ label, onPress, bottom }: { label: string; onPress: () => void; bottom: number }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{ color: 'rgba(255,255,255,0.24)' }}
      style={{
        position: 'absolute',
        right: 16,
        bottom,
        height: 56,
        paddingHorizontal: 20,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        overflow: 'hidden',
        backgroundColor: colors.primary,
        elevation: 6,
      }}
    >
      <DesignIcon name="plus" size={24} color={colors.onPrimary} strokeWidth={2.2} />
      <Text style={{ fontSize: 15, fontWeight: '600', color: colors.onPrimary }}>{label}</Text>
    </Pressable>
  );
}

/** Seletor completo de aparência: claro, escuro ou seguir o sistema. */
export function ThemeSelector() {
  const { preference, setPreference } = useTheme();
  const options: { value: ThemePreference; label: string }[] = [
    { value: 'light', label: 'Claro' },
    { value: 'dark', label: 'Escuro' },
    { value: 'system', label: 'Sistema' },
  ];
  return (
    <SegmentedButtons
      options={options.map((o) => o.label)}
      selected={options.findIndex((o) => o.value === preference)}
      onChange={(i) => setPreference(options[i].value)}
    />
  );
}

export function Button({
  title,
  onPress,
  secondary = false,
  plain = false,
  disabled = false,
  danger = false,
  icon,
}: {
  title: string;
  onPress: () => void;
  /** Cápsula com fundo tingido, para a ação secundária. */
  secondary?: boolean;
  /** Só texto, sem fundo: ações de menor peso, como "Agora não". */
  plain?: boolean;
  disabled?: boolean;
  danger?: boolean;
  icon?: IconName;
}) {
  const { styles, colors } = useTheme();
  const textColor = danger
    ? plain
      ? colors.danger
      : colors.onDanger
    : secondary || plain
      ? colors.primary
      : colors.onPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { flexDirection: 'row', gap: 8 },
        secondary && { backgroundColor: colors.soft },
        plain && { backgroundColor: 'transparent', minHeight: 44, paddingVertical: 10 },
        danger && !plain && { backgroundColor: colors.danger },
        pressed && { opacity: 0.7 },
        disabled && { opacity: 0.5 },
      ]}
    >
      {icon && <DesignIcon name={icon} size={20} color={textColor} strokeWidth={2.2} />}
      <Text style={[styles.buttonText, { color: textColor }, plain && { fontWeight: '500' }]}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { styles, colors, mode } = useTheme();
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        keyboardAppearance={mode}
        {...props}
        style={[
          styles.input,
          props.editable === false && { backgroundColor: colors.soft },
          props.style,
        ]}
      />
    </View>
  );
}
export function Busy() {
  const { colors } = useTheme();
  return <ActivityIndicator accessibilityLabel="Carregando" color={colors.primary} />;
}
export function ErrorText({ message }: { message: string | null }) {
  const { styles } = useTheme();
  return message ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {message}
    </Text>
  ) : null;
}

/** Quadrado arredondado colorido com ícone branco, como nos Ajustes do iOS. */
export function IconTile({
  icon,
  color,
  size = 30,
}: {
  icon: IconName;
  color?: string;
  size?: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.27,
        backgroundColor: color ?? colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <DesignIcon
        name={icon}
        size={Math.round(size * 0.6)}
        color={color ? '#ffffff' : colors.onPrimary}
        strokeWidth={2}
      />
    </View>
  );
}

type BadgeTone = 'tint' | 'success' | 'warning' | 'danger' | 'neutral';

/** Selo de status em cápsula (ex.: "Sua vez · até 20h", "Comprado"). */
export function Badge({ text, tone = 'tint' }: { text: string; tone?: BadgeTone }) {
  const { colors, mode } = useTheme();
  // Quando o selo vira "concluído" (tom de sucesso), ele dá um pequeno salto.
  // Não anima na primeira exibição nem com "Reduzir movimento" ativo.
  const scale = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (tone !== 'success') return;
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!live || reduce) return;
      scale.setValue(0.6);
      Animated.spring(scale, {
        toValue: 1,
        friction: 4,
        tension: 160,
        useNativeDriver: true,
      }).start();
    });
    return () => {
      live = false;
    };
  }, [text, tone, scale]);
  const dark = mode === 'dark';
  const palette: Record<BadgeTone, [string, string]> = {
    tint: [colors.soft, colors.primary],
    success: [dark ? '#12301d' : '#d6eedd', dark ? '#7ee2a0' : '#145f2a'],
    warning: [dark ? '#3a2312' : '#ffe1cc', colors.warning],
    danger: [colors.dangerSoft, colors.danger],
    neutral: [dark ? '#3a3a3c' : '#dedee4', colors.muted],
  };
  const [bg, fg] = palette[tone];
  return (
    <Animated.View
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 11,
        backgroundColor: bg,
        transform: [{ scale }],
      }}
    >
      <Text style={{ fontSize: 12, fontWeight: '600', color: fg }}>{text}</Text>
    </Animated.View>
  );
}

/**
 * Cabeçalho de lista. iOS: texto pequeno em caixa alta e cinza.
 * Android: subtítulo do Material 3, em caixa normal e na cor do app.
 */
export function ListHeader({ text }: { text: string }) {
  const { colors } = useTheme();
  const android = Platform.OS === 'android';
  return (
    <Text
      accessibilityRole="header"
      style={
        android
          ? {
              fontSize: 14,
              fontWeight: '600',
              color: colors.primary,
              marginLeft: 16,
              marginBottom: 8,
            }
          : {
              fontSize: 13,
              color: colors.muted,
              textTransform: 'uppercase',
              letterSpacing: 0.2,
              marginLeft: 16,
              marginBottom: 7,
            }
      }
    >
      {text}
    </Text>
  );
}

/** Lista agrupada (inset grouped): cabeçalho, linhas separadas e rodapé. */
export function Section({
  header,
  footer,
  children,
}: {
  header?: string;
  footer?: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View>
      {header && <ListHeader text={header} />}
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: Platform.OS === 'android' ? 12 : 16,
          overflow: 'hidden',
        }}
      >
        {items.map((child, i) => (
          <View key={i}>
            {i > 0 && (
              <View style={{ height: 1, backgroundColor: colors.border, marginLeft: 16 }} />
            )}
            {child}
          </View>
        ))}
      </View>
      {footer && (
        <Text
          style={{
            fontSize: 13,
            lineHeight: 18,
            color: colors.muted,
            marginHorizontal: 16,
            marginTop: 7,
          }}
        >
          {footer}
        </Text>
      )}
    </View>
  );
}

/** Linha de lista: ícone opcional, título, subtítulo, valor e seta quando é tocável. */
export function Row({
  title,
  subtitle,
  value,
  icon,
  iconColor,
  leading,
  trailing,
  onPress,
  tint = false,
  destructive = false,
  menu = false,
  chevron = true,
  accessibilityLabel,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  icon?: IconName;
  iconColor?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  onPress?: () => void;
  /** Título na cor de destaque (ex.: "Registrar meu pagamento"). */
  tint?: boolean;
  /** Ação destrutiva em vermelho, sem seta (ex.: "Excluir despesa"). */
  destructive?: boolean;
  /** O toque abre um menu de ações: mostra "…" no lugar da seta. */
  menu?: boolean;
  /** false em listas de escolha (a marca de seleção fica no lugar da seta). */
  chevron?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const body = (
    <>
      {leading ?? (icon ? <IconTile icon={icon} color={iconColor} /> : null)}
      <View style={{ flex: 1, gap: 1 }}>
        <Text
          style={{
            fontSize: 17,
            lineHeight: 22,
            color: destructive ? colors.danger : tint ? colors.primary : colors.ink,
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ fontSize: 14, lineHeight: 19, color: colors.muted }}>{subtitle}</Text>
        ) : null}
      </View>
      {value ? (
        <Text style={{ fontSize: 17, color: colors.muted, fontVariant: ['tabular-nums'] }}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {onPress && menu ? <DesignIcon name="more" color={colors.muted} /> : null}
      {onPress && chevron && !menu && !tint && !destructive ? <DesignIcon name="next" /> : null}
    </>
  );
  const style = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 11,
  };
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      android_ripple={{ color: colors.soft }}
      style={({ pressed }) => [
        style,
        // No Android o toque mostra a onda (ripple); no iOS a linha escurece.
        pressed && Platform.OS !== 'android' && { backgroundColor: colors.border },
      ]}
    >
      {body}
    </Pressable>
  );
}

/** Navegação entre meses: ‹ Setembro de 2026 › com áreas de toque de 44 pt. */
export function MonthSwitcher({
  label,
  onPrevious,
  onNext,
}: {
  label: string;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const { styles } = useTheme();
  return (
    <View style={styles.row}>
      <IconButton icon="back" label="Mês anterior" onPress={onPrevious} />
      <Text accessibilityLabel="Mês consultado" style={[styles.heading, { textAlign: 'center' }]}>
        {label}
      </Text>
      <IconButton icon="next" label="Próximo mês" onPress={onNext} />
    </View>
  );
}
