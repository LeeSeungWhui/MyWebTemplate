import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { Alert, Platform } from 'react-native';
import type { z as zod } from 'zod';
import { explanation, Failure } from './api/transport.ts';
import { Latest } from './model.ts';

export function useValidation() {
  const showing = useRef(false);
  return useCallback(function validate<T>(
    check: zod.ZodSafeParseResult<T>,
    message = '입력 내용을 확인해 주세요.',
    ref?: RefObject<{ focus(): void } | null>,
  ) {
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
  }, []);
}

export function useCountdown(until: number) {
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
  return useSyncExternalStore(subscribe, () =>
    until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0,
  );
}

export interface ActionFeedback {
  busy: boolean;
  error?: Failure;
  notice: string;
  seconds: number;
}
export function useAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure>();
  const [notice, setNotice] = useState('');
  const seconds = useCountdown(error?.retryAt ?? 0);
  async function submit(work: () => Promise<string | void>) {
    if (lock.current || seconds) return;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    setNotice('');
    try {
      setNotice((await work()) || '');
    } catch (e) {
      setError(e instanceof Failure ? e : new Failure(explanation(e)));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return {
    busy,
    disabled: busy || seconds > 0,
    submit,
    error,
    notice,
    seconds,
    clear(accountChanged = false) {
      setNotice('');
      if (accountChanged || !seconds) setError(undefined);
    },
  };
}

type Load<T> = { key: unknown; revision: number; version: number; data?: T; error?: Failure };
export function useLoad<T>(fetchData: (signal: AbortSignal) => Promise<T>, revision = 0) {
  const [latest] = useState(() => new Latest());
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<Load<T>>();
  const refresh = useCallback(() => {
    latest.cancel();
    setVersion((n) => n + 1);
  }, [latest]);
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
            error: error instanceof Failure ? error : new Failure(explanation(error)),
          }));
      },
    );
    return () => latest.cancel();
  }, [fetchData, latest, revision, version]);
  function publish(data: T) {
    latest.cancel();
    setState({ key: fetchData, data, revision, version });
  }
  const current = state?.key === fetchData ? state : undefined;
  const pending = current?.version !== version || current.revision !== revision;
  return { data: current?.data, error: pending ? undefined : current.error, pending, refresh, publish };
}
