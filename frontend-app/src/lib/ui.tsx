/**
 * 파일명: src/lib/ui.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 제품 화면이 함께 쓰는 색상·스타일·기본 부품
 */

import Feather from '@expo/vector-icons/Feather';
import {
  type ComponentProps,
  type ComponentRef,
  createContext,
  type ReactNode,
  type Ref,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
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
  type TextInputProps,
  View,
} from 'react-native';
import { explanation, type Failure } from './failure.ts';
import { type ActionFeedback, useCountdown } from './hooks.ts';

/** 내용을 감싸는 부품의 계약 */
interface FrameProps {
  /** 감쌀 내용 */
  children: ReactNode;
}

/** 글자 계약 */
interface CopyProps {
  /** 보여 줄 문구 */
  children: ReactNode;
  /** 크기와 굵기. 본문과 라벨이 아니면 제목으로 읽는다. */
  kind?: 'hero' | 'title' | 'heading' | 'body' | 'label';
  /** 색상 역할 */
  tone?: 'text' | 'muted' | 'accent' | 'error';
}

/** 버튼 계약 */
interface ButtonProps {
  /** 버튼 문구이자 기본 접근성 이름 */
  label: string;
  /** 눌렀을 때의 동작 */
  onPress: () => void;
  /** 사용할 수 없음 */
  disabled?: boolean;
  /** 화면의 주요 동작 */
  primary?: boolean;
  /** 되돌릴 수 없는 동작 */
  danger?: boolean;
  /** 선택된 항목 */
  selected?: boolean;
  /** 좁은 크기 */
  compact?: boolean;
  /** 문구 앞 아이콘 */
  icon?: ComponentProps<typeof Feather>['name'];
  /** 문구만으로 대상을 알 수 없을 때의 접근성 이름 */
  accessibilityLabel?: string;
}

/** 하나만 고르는 버튼 묶음의 계약 */
interface ChoicesProps<K extends string> {
  /** 값과 화면 이름 */
  options: Record<K, string>;
  /** 현재 값 */
  value: K;
  /** 고른 값 전달 */
  choose: (value: K) => void;
  /** 모두 사용할 수 없음 */
  disabled?: boolean;
}

/** 이름표가 있는 입력칸의 계약 */
interface FieldProps extends TextInputProps {
  /** 이름표이자 접근성 이름 */
  label: string;
  /** 검증 뒤 초점을 되돌릴 참조 */
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
}

/** 켜고 끄는 설정의 계약 */
interface ToggleProps {
  /** 이름표이자 접근성 이름 */
  label: string;
  /** 켜짐 여부 */
  value: boolean;
  /** 바꾼 값 전달 */
  change: (next: boolean) => void;
  /** 사용할 수 없음 */
  disabled?: boolean;
}

/** 결과와 오류 안내의 계약 */
interface NoticeProps {
  /** 안내 문구. 비어 있으면 그리지 않는다. */
  children: string;
  /** 오류 안내 */
  error?: boolean;
  /** 낭독하지 않는 진행 중 문구 */
  silent?: boolean;
  /** 낭독을 한 번으로 묶는 기준. 남은 시간이 문구를 바꿔도 같은 오류면 다시 읽지 않는다. */
  about?: unknown;
}

/** 제출 결과 안내의 계약 */
interface FeedbackProps {
  /** 제출 상태 */
  action: ActionFeedback;
}

/** 조회 상태 안내에 필요한 값 */
interface LoadFeedback {
  /** 조회 중 여부 */
  pending: boolean;
  /** 마지막 조회의 오류 */
  error?: Failure;
  /** 다시 조회 */
  refresh: () => void;
}

/** 조회 상태 안내의 계약 */
interface LoadStateProps {
  /** 조회 상태 */
  load: LoadFeedback;
}

const light = {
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
const dark: typeof light = {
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
const Palette = createContext(light);
/** 가려진 탭이나 뒤에 놓인 화면이면 false. 보이지 않는 안내는 낭독하지 않는다. */
const Shown = createContext(true);
const styles = StyleSheet.create({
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

/**
 * @description 키보드를 피하는 한 화면의 스크롤 영역
 * @param props - 화면 내용
 * @returns 최대 폭 840의 가운데 정렬 화면
 * @throws 없음
 */
const Page = ({ children }: FrameProps) => {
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
};

/**
 * @description 관련 내용을 묶는 테두리 영역
 * @param props - 묶을 내용
 * @returns 테두리가 있는 세로 묶음
 * @throws 없음
 */
const Panel = ({ children }: FrameProps) => {
  const c = useContext(Palette);
  return <View style={[styles.panel, { backgroundColor: c.surface, borderColor: c.line }]}>{children}</View>;
};

/**
 * @description 역할에 맞춘 크기와 색상의 글자
 * @param props - 문구와 역할
 * @returns 글자. 제목 역할이면 접근성 제목
 * @throws 없음
 */
const Copy = ({ children, kind = 'body', tone = 'text' }: CopyProps) => {
  const c = useContext(Palette);
  return (
    <Text
      accessibilityRole={kind === 'body' || kind === 'label' ? undefined : 'header'}
      style={[styles[kind], { color: c[tone], flexShrink: 1 }]}
    >
      {children}
    </Text>
  );
};

/**
 * @description 터치 높이와 키보드 초점 표시를 갖춘 버튼
 * @param props - 문구·동작·강조
 * @returns 접근성 상태를 가진 버튼
 * @throws 없음
 */
const Button = ({
  label,
  onPress,
  disabled = false,
  primary = false,
  danger = false,
  selected,
  icon,
  compact = false,
  accessibilityLabel,
}: ButtonProps) => {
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
};

/**
 * @description 여러 값 중 하나를 고르는 버튼 묶음
 * @param props - 고를 값과 현재 값
 * @returns 선택 상태를 표시한 버튼들
 * @throws 없음
 */
const Choices = <K extends string>({ options, value, choose, disabled }: ChoicesProps<K>) => (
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

/**
 * @description 이름표와 초점 표시가 있는 입력칸. 자동 수정과 대문자 변환은 끈다.
 * @param props - 이름표와 입력 속성
 * @returns 이름표가 붙은 입력칸
 * @throws 없음
 */
const Field = ({ label, inputRef, ...props }: FieldProps) => {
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
};

/**
 * @description 이름표가 있는 켜기·끄기 스위치
 * @param props - 이름표와 현재 값
 * @returns 스위치 한 줄
 * @throws 없음
 */
const Toggle = ({ label, value, change, disabled }: ToggleProps) => {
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
};

/**
 * @description 결과나 오류 한 건의 안내와 iOS 낭독 요청
 * @param props - 문구와 낭독 기준
 * @returns 안내 문구. 비어 있으면 null
 * @throws 없음
 */
const Notice = ({ children, error = false, silent = false, about = children }: NoticeProps) => {
  const c = useContext(Palette);
  const shown = useContext(Shown);
  const announce = useEffectEvent(() => {
    // Android는 accessibilityLiveRegion이 스스로 알린다.
    if (Platform.OS === 'ios' && shown && children) AccessibilityInfo.announceForAccessibility(children);
  });
  /** @description 새 안내마다 한 번만 낭독 */
  useEffect(() => {
    if (about && !silent) announce();
  }, [about, silent]);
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
};

/**
 * @description 제출의 진행 중·오류·성공 안내
 * @param props - 제출 상태
 * @returns 상태에 맞는 안내 하나
 * @throws 없음
 */
const Feedback = ({ action }: FeedbackProps) => {
  const { error } = action;
  if (action.busy) return <Notice silent>처리 중입니다…</Notice>;
  if (error)
    return (
      <Notice error about={error}>
        {explanation(error, action.seconds)}
      </Notice>
    );
  return <Notice>{action.notice}</Notice>;
};

/**
 * @description 조회 중 표시와 실패 안내·다시 시도
 * @param props - 조회 상태
 * @returns 성공한 뒤에는 null
 * @throws 없음
 */
const LoadState = ({ load }: LoadStateProps) => {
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
        <Button disabled={!!seconds} label={seconds ? `${seconds}초 후 재시도` : '다시 시도'} onPress={load.refresh} />
      </View>
    );
  return null;
};

export {
  Button,
  Choices,
  Copy,
  dark,
  Feedback,
  Field,
  LoadState,
  light,
  Notice,
  Page,
  Palette,
  Panel,
  Shown,
  styles,
  Toggle,
};
