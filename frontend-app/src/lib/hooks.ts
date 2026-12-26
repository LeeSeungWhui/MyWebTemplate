/**
 * 파일명: src/lib/hooks.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 검증 안내·대기 시간·제출·조회의 공용 훅
 */

import { type RefObject, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Platform } from 'react-native';
import type { z as zod } from 'zod';
import { type Failure, toFailure } from './failure.ts';
import { Latest } from './latest.ts';

/** 초점을 되돌릴 입력칸 */
interface Focusable {
  /** 입력칸으로 초점 이동 */
  focus: () => void;
}

/** 제출 결과를 보여 주는 데 필요한 상태 */
interface ActionFeedback {
  /** 처리 중 여부 */
  busy: boolean;
  /** 마지막 제출의 오류 */
  error?: Failure;
  /** 마지막 제출의 성공 문구. 없으면 빈 문자열 */
  notice: string;
  /** 다시 제출할 때까지 남은 초 */
  seconds: number;
}

/** 조회 결과와 그 결과를 만든 요청 */
interface Load<T> {
  /** 조회 함수. 바뀌면 이전 결과를 버린다. */
  key: unknown;
  /** 화면 밖에서 올리는 갱신 번호 */
  revision: number;
  /** 새로고침 번호 */
  version: number;
  /** 마지막으로 성공한 값 */
  data?: T;
  /** 마지막 요청의 오류 */
  error?: Failure;
}

/**
 * @description 첫 입력 오류를 확인창으로 한 번 알리고 닫은 뒤 입력칸으로 돌아가는 검증
 * @returns 검사 결과·안내 문구·입력칸을 받아 통과한 값 또는 undefined를 돌려주는 함수
 * @throws 없음
 */
const useValidation = () => {
  const showing = useRef(false);
  return useCallback(
    <T>(
      check: zod.ZodSafeParseResult<T>,
      message = '입력 내용을 확인해 주세요.',
      ref?: RefObject<Focusable | null>,
    ) => {
      if (showing.current) return;
      if (check.success) return check.data;
      showing.current = true;
      const dismiss = () => {
        showing.current = false;
        ref?.current?.focus();
      };
      if (Platform.OS === 'web') {
        window.alert(message);
        dismiss();
      } else {
        Alert.alert('', message, [{ text: '확인', onPress: dismiss }], { cancelable: false });
      }
    },
    [],
  );
};

/**
 * @description 지정한 시각까지 매초 줄어드는 대기 시간
 * @param until - 끝나는 시각(epoch ms). 0이면 대기 없음
 * @returns 남은 초
 * @throws 없음
 */
const useCountdown = (until: number) => {
  const subscribe = useCallback(
    (tick: () => void) => {
      if (until <= Date.now()) return () => {};
      const timer = setInterval(() => {
        tick();
        if (Date.now() >= until) clearInterval(timer);
      }, 1000);
      return () => clearInterval(timer);
    },
    [until],
  );
  return useSyncExternalStore(subscribe, () => (until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0));
};

/**
 * @description 중복 제출을 막고 결과와 429 대기를 보관하는 제출
 * @returns 진행 상태, 결과, 제출 함수, 결과 지우기
 * @throws 없음. 작업의 예외는 error로 보관한다.
 */
const useAction = () => {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure>();
  const [notice, setNotice] = useState('');
  const seconds = useCountdown(error?.retryAt ?? 0);
  const submit = async (work: () => Promise<string | undefined>) => {
    if (lock.current || seconds) return;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    setNotice('');
    try {
      setNotice((await work()) || '');
    } catch (e) {
      setError(toFailure(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  // 계정을 바꾸지 않은 수정은 429 대기를 풀지 않는다.
  const clear = (accountChanged = false) => {
    setNotice('');
    if (accountChanged || !seconds) setError(undefined);
  };
  return { busy, disabled: busy || seconds > 0, submit, error, notice, seconds, clear };
};

/**
 * @description 마지막 요청만 반영하고 다시 조회하는 동안 이전 값을 유지하는 조회
 * @param fetchData - 취소 신호를 받는 조회 함수. 참조가 바뀌면 새로 조회한다.
 * @param revision - 올리면 다시 조회하는 번호
 * @returns 값, 오류, 조회 중 여부, 새로고침, 값 직접 반영
 * @throws 없음. 조회의 예외는 error로 보관한다.
 */
const useLoad = <T>(fetchData: (signal: AbortSignal) => Promise<T>, revision = 0) => {
  const [latest] = useState(() => new Latest());
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<Load<T>>();
  const refresh = useCallback(() => {
    latest.cancel();
    setVersion((n) => n + 1);
  }, [latest]);
  /** @description 조회 시작과 화면을 떠날 때의 취소 */
  useEffect(() => {
    const signal = latest.start();
    const id = { key: fetchData, revision, version };
    void fetchData(signal).then(
      (data) => {
        if (!signal.aborted) setState({ ...id, data });
      },
      (error) => {
        if (!signal.aborted)
          setState((prev) => ({
            ...id,
            data: prev?.key === fetchData ? prev.data : undefined,
            error: toFailure(error),
          }));
      },
    );
    return () => latest.cancel();
  }, [fetchData, latest, revision, version]);
  const publish = (data: T) => {
    latest.cancel();
    setState({ key: fetchData, data, revision, version });
  };
  const current = state?.key === fetchData ? state : undefined;
  const pending = current?.version !== version || current.revision !== revision;
  return { data: current?.data, error: pending ? undefined : current.error, pending, refresh, publish };
};

export type { ActionFeedback };
export { useAction, useCountdown, useLoad, useValidation };
