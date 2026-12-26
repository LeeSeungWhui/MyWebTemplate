import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useCountdown, type ActionFeedback } from './hooks.ts';
import { explanation, type Failure } from './api/transport.ts';

export const light = {
  bg: '#f3f7f7',
  surface: '#ffffff',
  text: '#112e33',
  muted: '#50666b',
  accent: '#006e66',
  tint: '#dbf4ee',
  line: '#c5d5d5',
  error: '#aa3034',
  onAccent: '#ffffff',
  focus: '#1d6ac1',
};
export const dark: typeof light = {
  bg: '#0c181d',
  surface: '#15282e',
  text: '#effafb',
  muted: '#b0c7ca',
  accent: '#65dfc9',
  tint: '#153f40',
  line: '#405960',
  error: '#ff9f9f',
  onAccent: '#082522',
  focus: '#85c3ff',
};
export const Palette = createContext(light);
export const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1, flexShrink: 1 },
  center: { flex: 1, justifyContent: 'center', padding: 24 },
  stack: { gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  split: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  page: { width: '100%', maxWidth: 840, alignSelf: 'center', padding: 18, paddingBottom: 56, gap: 18 },
  panel: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 14 },
  hero: { fontWeight: '800', fontSize: 32 },
  title: { fontWeight: '800', fontSize: 23 },
  heading: { fontWeight: '700', fontSize: 18 },
  body: { fontSize: 16 },
  label: { fontSize: 14, fontWeight: '600' },
  button: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '100%',
    flexDirection: 'row',
    gap: 7,
  },
  buttonText: { fontSize: 15, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  compact: { minHeight: 44, paddingHorizontal: 11, paddingVertical: 8 },
  dim: { opacity: 0.5 },
  focus: { borderWidth: 2 },
  input: {
    fontSize: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 10,
    minHeight: 50,
  },
  multiline: { minHeight: 100, textAlignVertical: 'top' },
  notice: { borderLeftWidth: 3, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15 },
  divider: { borderBottomWidth: 1, paddingBottom: 12, gap: 8 },
});
export function Page({ children }: { children: ReactNode }) {
  const c = useContext(Palette);
  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: c.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
export function Panel({ children }: { children: ReactNode }) {
  const c = useContext(Palette);
  return <View style={[styles.panel, { backgroundColor: c.surface, borderColor: c.line }]}>{children}</View>;
}
export function Copy({
  children,
  kind = 'body',
  tone = 'text',
}: {
  children: ReactNode;
  kind?: 'hero' | 'title' | 'heading' | 'body' | 'label';
  tone?: 'text' | 'muted' | 'accent' | 'error';
}) {
  const c = useContext(Palette);
  return (
    <Text
      accessibilityRole={kind === 'body' || kind === 'label' ? undefined : 'header'}
      style={[styles[kind], { color: c[tone], flexShrink: 1 }]}
    >
      {children}
    </Text>
  );
}
export function Button({
  label,
  onPress,
  disabled = false,
  primary = false,
  danger = false,
  selected,
  icon,
  compact = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
  selected?: boolean;
  compact?: boolean;
  icon?: React.ComponentProps<typeof Feather>['name'];
  accessibilityLabel?: string;
}) {
  const c = useContext(Palette);
  const [focus, setFocus] = useState(false);
  const color = danger ? c.error : primary ? c.onAccent : c.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={({ pressed }) => [
        styles.button,
        compact && styles.compact,
        {
          backgroundColor: primary ? c.accent : selected ? c.tint : c.surface,
          borderColor: focus ? c.focus : danger ? c.error : primary || selected ? c.accent : c.line,
        },
        focus && styles.focus,
        (disabled || pressed) && styles.dim,
      ]}
    >
      {icon && <Feather name={icon} size={18} color={color} accessible={false} />}
      <Text style={[styles.buttonText, { color }]}>{label}</Text>
    </Pressable>
  );
}
export function Choices<K extends string>({
  options,
  value,
  choose,
  disabled,
}: {
  options: Record<K, string>;
  value: K;
  choose: (value: K) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.row}>
      {(Object.keys(options) as K[]).map((key) => (
        <Button
          key={key}
          compact
          selected={key === value}
          label={options[key]}
          onPress={() => choose(key)}
          disabled={disabled}
        />
      ))}
    </View>
  );
}
export function Field({
  label,
  inputRef,
  ...props
}: TextInputProps & { label: string; inputRef?: Ref<React.ComponentRef<typeof TextInput>> }) {
  const c = useContext(Palette);
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Copy kind="label">{label}</Copy>
      <TextInput
        accessibilityLabel={label}
        ref={inputRef}
        autoCorrect={false}
        autoCapitalize="none"
        placeholderTextColor={c.muted}
        selectionColor={c.accent}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={[
          styles.input,
          props.multiline && styles.multiline,
          { color: c.text, backgroundColor: c.surface, borderColor: focus ? c.focus : c.line },
          focus && styles.focus,
        ]}
        {...props}
      />
    </View>
  );
}
export function Toggle({
  label,
  value,
  change,
  disabled,
}: {
  label: string;
  value: boolean;
  change: (next: boolean) => void;
  disabled?: boolean;
}) {
  const c = useContext(Palette);
  return (
    <View style={styles.split}>
      <Copy>{label}</Copy>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={change}
        disabled={disabled}
        trackColor={{ true: c.accent, false: c.line }}
      />
    </View>
  );
}
// False behind another tab or screen: a notice that nobody sees is not read aloud either.
export const Shown = createContext(true);
export function Notice({
  children,
  error = false,
  silent = false,
  about = children,
}: {
  children: string;
  error?: boolean;
  silent?: boolean;
  // A countdown rewrites the text of one failure; the failure itself is announced once.
  about?: unknown;
}) {
  const c = useContext(Palette);
  const shown = useContext(Shown);
  const announce = useEffectEvent(() => {
    // Android announces its live region by itself.
    if (Platform.OS === 'ios' && shown && children && !silent)
      AccessibilityInfo.announceForAccessibility(children);
  });
  useEffect(() => announce(), [about, silent]);
  const color = error ? c.error : c.accent;
  return children ? (
    <Text
      accessibilityRole={error ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={[styles.notice, { color, borderColor: color }]}
    >
      {children}
    </Text>
  ) : null;
}
export function Feedback({ action }: { action: ActionFeedback }) {
  const { error } = action;
  if (action.busy) return <Notice silent>처리 중입니다…</Notice>;
  if (error)
    return (
      <Notice error about={error}>
        {explanation(error, action.seconds)}
      </Notice>
    );
  return <Notice>{action.notice}</Notice>;
}
export function LoadState({ load }: { load: { pending: boolean; error?: Failure; refresh: () => void } }) {
  const seconds = useCountdown(load.error?.retryAt ?? 0);
  const c = useContext(Palette);
  if (load.pending)
    return (
      <View style={styles.row}>
        <ActivityIndicator color={c.accent} />
        <Copy tone="muted">불러오는 중…</Copy>
      </View>
    );
  if (load.error)
    return (
      <View style={styles.stack}>
        <Notice error about={load.error}>
          {explanation(load.error, seconds)}
        </Notice>
        <Button
          disabled={!!seconds}
          label={seconds ? `${seconds}초 후 재시도` : '다시 시도'}
          onPress={load.refresh}
        />
      </View>
    );
  return null;
}
