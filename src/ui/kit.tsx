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
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { DesignIcon, IconName } from './DesignIcon';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemePreference } from './theme';
export { useTheme };

/** Indica que a tela está dentro das abas, para reservar espaço à barra flutuante. */
export const TabInsetContext = React.createContext(false);
/** Botão redondo com ícone, usado na barra de navegação (voltar, +, avisos). */
export function IconButton({
  icon,
  label,
  onPress,
  size = 44,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
}) {
  const { colors, mode } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: mode === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <DesignIcon
        name={icon}
        size={icon === 'back' || icon === 'next' || icon === 'xmark' ? 20 : 22}
      />
    </Pressable>
  );
}

/** Botão de texto em cápsula da barra (ex.: Editar). `prominent` usa a cor do app. */
export function BarButton({
  title,
  onPress,
  prominent = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  prominent?: boolean;
  disabled?: boolean;
}) {
  const { colors, mode } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: 18,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: prominent ? colors.primary : colors.surface,
        borderWidth: prominent ? 0 : 1,
        borderColor: mode === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
        opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
      })}
    >
      <Text
        style={{
          fontSize: 17,
          fontWeight: prominent ? '600' : '500',
          color: prominent ? colors.onPrimary : colors.ink,
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}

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
}) {
  const { styles, colors } = useTheme();
  const inTabs = React.useContext(TabInsetContext);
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
          contentContainerStyle={[styles.content, inTabs && { paddingBottom: 120 }]}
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
                {actions ? <View style={[styles.row, { gap: 10 }]}>{actions}</View> : null}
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
          style={[styles.heading, { flex: 1, textAlign: 'center' }]}
        >
          {title}
        </Text>
        {sheet.action && sheet.onAction ? (
          <BarButton
            title={sheet.action}
            prominent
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
      <SafeAreaProvider>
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
      </SafeAreaProvider>
    </Modal>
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
    <Segmented
      options={options.map((o) => o.label)}
      selected={options.findIndex((o) => o.value === preference)}
      onChange={(i) => setPreference(options[i].value)}
    />
  );
}

/** Controle segmentado (UISegmentedControl): troca o conteúdo da mesma tela. */
export function Segmented({
  options,
  selected,
  onChange,
}: {
  options: string[];
  selected: number;
  onChange: (index: number) => void;
}) {
  const { styles, colors, mode } = useTheme();
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {options.map((label, i) => {
        const on = i === selected;
        return (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(i)}
            style={[
              {
                flex: 1,
                minHeight: 34,
                paddingHorizontal: 8,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 100,
              },
              on && {
                backgroundColor: mode === 'dark' ? '#5a5a5f' : colors.surface,
                shadowColor: '#000',
                shadowOpacity: 0.12,
                shadowRadius: 4,
                shadowOffset: { width: 0, height: 2 },
                elevation: 2,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{ fontSize: 14, fontWeight: on ? '600' : '500', color: colors.ink }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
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
      {header && (
        <Text
          style={{
            fontSize: 13,
            color: colors.muted,
            textTransform: 'uppercase',
            letterSpacing: 0.2,
            marginLeft: 16,
            marginBottom: 7,
          }}
        >
          {header}
        </Text>
      )}
      <View style={{ backgroundColor: colors.surface, borderRadius: 16, overflow: 'hidden' }}>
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
      style={({ pressed }) => [style, pressed && { backgroundColor: colors.border }]}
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
