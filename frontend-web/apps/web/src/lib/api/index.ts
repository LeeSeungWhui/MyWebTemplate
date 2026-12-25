/**
 * 파일명: src/lib/api/index.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 등록한 업무의 입력과 응답을 연결하는 세 가지 API 파사드
 */

import type { QueryFunctionContext, QueryKey, UseQueryOptions, UseQueryResult } from '@tanstack/react-query';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useRef } from 'react';
import {
  CHANGE_PASSWORD,
  COMPLETE_RESET,
  GET_SESSION,
  LOGIN,
  LOGOUT,
  REQUEST_RESET,
  REVOKE_ALL,
  SIGNUP,
} from '../../features/auth/authOperations.ts';
import type { loginValidation } from '../../features/auth/loginValidation.ts';
import type { requestValidation } from '../../features/auth/requestValidation.ts';
import type { resetValidation } from '../../features/auth/resetValidation.ts';
import type { signupValidation } from '../../features/auth/signupValidation.ts';
import { acceptProfile } from '../../features/settings/acceptProfile.ts';
import { GET_PROFILE, UPDATE_PROFILE } from '../../features/settings/profileOperations.ts';
import { acceptStats } from '../../features/tasks/acceptStats.ts';
import { acceptTasks } from '../../features/tasks/acceptTasks.ts';
import { parseCreate } from '../../features/tasks/parseCreate.ts';
import { parseUpdate } from '../../features/tasks/parseUpdate.ts';
import { readTask, type Task } from '../../features/tasks/readTask.ts';
import { readTaskPath, type TaskPath } from '../../features/tasks/readTaskPath.ts';
import type { TaskQuery } from '../../features/tasks/readTaskQuery.ts';
import {
  CREATE_TASK,
  DELETE_TASK,
  GET_STATS,
  GET_TASK,
  LIST_TASKS,
  UPDATE_TASK,
} from '../../features/tasks/taskOperations.ts';
import type { zod } from '../schema.ts';
import { type ApiRouteContext, type HttpReply, type RequestParts, sendRequest } from './client.ts';
import { extractApiError } from './extractApiError.ts';
import { queryKey, type ReadOperation } from './queryKey.ts';
import { readObject } from './readObject.ts';
import { readSuccess, type Success } from './readSuccess.ts';

/** 전송 설정과 쿼리 실행 권한은 파사드에서만 소유 */
interface ReservedOptions {
  /** 요청별 클라이언트 */
  client?: never;
  /** 요청 대상 */
  url?: never;
  /** 네트워크 전송 구현 */
  fetch?: never;
  /** 고정 BFF 주소 */
  baseUrl?: never;
  /** 고정 HTTP 방식 */
  method?: never;
  /** 고정 조회 함수 */
  queryFn?: never;
  /** 고정 캐시 키 */
  queryKey?: never;
}

/** 요청 객체의 간접 전달에서도 업무 필드 밖의 키를 차단 */
interface StrictRequest<TBase, TInput> {
  /** 추가 키와 승인하지 않은 헤더를 허용하지 않는 호출 값 */
  fields: TInput & {
    [Field in keyof TInput]: Field extends keyof TBase
      ? { [Key in keyof (TInput[Field] & {}) as Key extends keyof (TBase[Field] & {}) ? never : Key]: never }
      : never;
  };
}

/** 조회 훅의 허용 재정의 */
interface QueryOverrides<TQueryFnData, TSelected> extends ReservedOptions {
  /** 조건부 조회 여부 */
  enabled?: boolean;
  /** 조회 결과 변환 */
  select?: (queryData: TQueryFnData) => TSelected;
  /** 중앙 알람 대신 통신 실패까지 화면이 직접 표시할지 여부 */
  inlineError?: boolean;
}

/** 뮤테이션 허용 옵션 */
interface PostOptions extends ReservedOptions {
  /** 성공 후 무효화할 캐시 키 목록 */
  invalidateKeys?: QueryKey[];
  /** 성공 알림 문구 */
  successMessage?: string;
  /** 동시 로딩 표시 여부 */
  showLoading?: boolean;
  /** 중앙 알람 대신 통신 실패까지 화면이 직접 표시할지 여부 */
  inlineError?: boolean;
}

/** 공용 뮤테이션 메타 값 */
interface MutationMetaValue {
  /** 메타 확장 키 */
  [metaKey: string]: unknown;
  /** 동시 로딩 표시 여부 */
  showLoading: boolean;
  /** 중앙 알람 생략 여부 */
  inlineError: boolean;
}

/** 값이 바뀐 프로필·알림 항목만 저장 */
interface ProfileEdit {
  /** 사용자 표시 이름 */
  userNm?: string | null;
  /** 메일 알림 */
  emailNotifyYn?: boolean | null;
  /** 문자 알림 */
  smsNotifyYn?: boolean | null;
  /** 푸시 알림 */
  pushNotifyYn?: boolean | null;
}

/** 멱등 요청만 허용하는 헤더 */
interface RetryKey {
  /** 동일 본문 재시도용 식별자 */
  'Idempotency-Key'?: string;
}

/**
 * @description 입력을 받지 않는 작업에서 전송 제어와 본문 제외
 * @param _request - 사용하지 않는 빈 인자
 * @returns 빈 요청 값
 * @throws 없음
 */
const parseEmpty = (_request: ReservedOptions = {}): RequestParts => ({});

/**
 * @description 로그인 본문에서 계정·암호·로그인 유지 선택
 * @param request - 로그인 입력
 * @returns 로그인 본문
 * @throws 없음
 */
const parseLogin = (request: { body: zod.output<typeof loginValidation> }): RequestParts => {
  const { username, password, rememberMe } = request.body;
  return { body: { username, password, rememberMe } };
};

/**
 * @description 가입 본문과 재시도 키 선택
 * @param request - 가입 입력
 * @returns 가입 요청
 * @throws 없음
 */
const parseSignup = (request: { body: zod.output<typeof signupValidation>; headers?: RetryKey }): RequestParts => {
  const { userNm, emailTxt, password } = request.body;
  return { body: { userNm, emailTxt, password }, idempotencyKey: request.headers?.['Idempotency-Key'] };
};

/**
 * @description 비밀번호 재설정 링크 요청 주소 선택
 * @param request - 이메일 입력
 * @returns 재설정 요청 본문
 * @throws 없음
 */
const parseResetRequest = (request: { body: zod.output<typeof requestValidation> }): RequestParts => ({
  body: { email: request.body.email },
});

/**
 * @description 재설정 토큰과 새 비밀번호 선택
 * @param request - 비밀번호 재설정 입력
 * @returns 비밀번호 재설정 본문
 * @throws 없음
 */
const parseReset = (request: { body: zod.output<typeof resetValidation> }): RequestParts => {
  const { token, newPassword } = request.body;
  return { body: { token, newPassword } };
};

/**
 * @description 확인용 값 없이 비밀번호 변경 정보 선택
 * @param request - 현재·새 비밀번호
 * @returns 비밀번호 변경 본문
 * @throws 없음
 */
const parsePassword = (request: { body: { currentPassword: string; newPassword: string } }): RequestParts => {
  const { currentPassword, newPassword } = request.body;
  return { body: { currentPassword, newPassword } };
};

/**
 * @description 키와 전송이 함께 사용할 업무 검색 조건 선택
 * @param request - 목록 검색 조건
 * @returns 검색 조건
 * @throws 없음
 */
const parseList = (request: { query?: TaskQuery } = {}): RequestParts => ({ query: request.query });

/**
 * @description 상세 조회·삭제의 경로 변수 선택
 * @param request - 대상 업무
 * @returns 검증된 경로 변수
 * @throws 잘못된 업무 번호 거절
 */
const parseTaskPath = (request: { path: TaskPath }): RequestParts => ({ path: readTaskPath(request.path) });

/**
 * @description 프로필과 알림 선택의 부분 저장
 * @param request - 변경한 값
 * @returns 프로필 저장 본문
 * @throws 없음
 */
const parseProfile = (request: { body: ProfileEdit }): RequestParts => {
  const { userNm, emailNotifyYn, smsNotifyYn, pushNotifyYn } = request.body;
  return { body: { userNm, emailNotifyYn, smsNotifyYn, pushNotifyYn } };
};

/**
 * @description 회원 표시 값만 승인
 * @param reply - 세션 확인 응답
 * @returns 회원 여부
 * @throws 비정상 상태·회원 표시 거절
 */
const isAuthenticated = (reply: HttpReply): boolean => {
  const { authenticated } = readObject(reply.payload);
  if (reply.status !== 200 || typeof authenticated !== 'boolean') throw new Error('Invalid session');
  return authenticated;
};

/**
 * @description 쿠키 처리로 종료되는 작업의 빈 응답 판정
 * @param reply - 세션 작업 응답
 * @returns 없음
 * @throws 204 외의 상태 거절
 */
const acceptEmpty = (reply: HttpReply): void => {
  if (reply.status !== 204) throw new Error('Invalid session response');
};

/**
 * @description 가입 성공과 사용자 표시 정보 확인
 * @param reply - 가입 응답
 * @returns 없음
 * @throws 잘못된 가입 결과 거절
 */
const acceptSignup = (reply: HttpReply): void => {
  const { userId, userNm } = readSuccess(reply, 201).result;
  if (typeof userId !== 'string' || typeof userNm !== 'string') throw new Error('Invalid signup');
};

/**
 * @description 재설정 요청 접수 확인
 * @param reply - 재설정 링크 요청 응답
 * @returns 없음
 * @throws 접수되지 않은 응답 거절
 */
const acceptResetRequest = (reply: HttpReply): void => {
  if (readSuccess(reply).result.accepted !== true) throw new Error('Invalid reset request');
};

/**
 * @description 재설정 완료 확인
 * @param reply - 재설정 응답
 * @returns 없음
 * @throws 완료되지 않은 응답 거절
 */
const acceptReset = (reply: HttpReply): void => {
  if (readSuccess(reply).result.completed !== true) throw new Error('Invalid password reset');
};

/**
 * @description 비밀번호 변경 완료 확인
 * @param reply - 비밀번호 변경 응답
 * @returns 없음
 * @throws 변경되지 않은 응답 거절
 */
const acceptPassword = (reply: HttpReply): void => {
  if (readSuccess(reply).result.changed !== true) throw new Error('Invalid password change');
};

/**
 * @description 신규 업무와 서버가 부여한 번호 확인
 * @param reply - 등록 응답
 * @returns 신규 업무 번호
 * @throws 올바르지 않은 등록 결과 거절
 */
const acceptCreated = (reply: HttpReply): number => readTask(readSuccess(reply, 201).result).taskId;

/**
 * @description 조회·수정 대상과 응답 업무 번호 대조
 * @param reply - 업무 응답
 * @param request - 대상 업무 요청
 * @returns 검증된 업무
 * @throws 잘못된 항목 또는 대상 불일치 거절
 */
const acceptTask = (reply: HttpReply, request: RequestParts): Success<Task> => {
  const envelope = readSuccess(reply);
  const task = readTask(envelope.result);
  if (task.taskId !== request.path?.taskId) throw new Error('Unexpected task ID');
  return { ...envelope, result: task };
};

/**
 * @description 삭제 대상과 완료된 업무 번호 대조
 * @param reply - 삭제 응답
 * @param request - 대상 업무 요청
 * @returns 없음
 * @throws 삭제 대상 불일치 거절
 */
const acceptDeleted = (reply: HttpReply, request: RequestParts): void => {
  if (readSuccess(reply).result.taskId !== request.path?.taskId) throw new Error('Unexpected deleted task ID');
};

const OPERATION_POLICIES = [
  { operation: GET_SESSION, input: parseEmpty, accept: isAuthenticated },
  { operation: LOGIN, input: parseLogin, accept: acceptEmpty },
  { operation: LOGOUT, input: parseEmpty, accept: acceptEmpty },
  { operation: REVOKE_ALL, input: parseEmpty, accept: acceptEmpty },
  { operation: SIGNUP, input: parseSignup, accept: acceptSignup },
  { operation: REQUEST_RESET, input: parseResetRequest, accept: acceptResetRequest },
  { operation: COMPLETE_RESET, input: parseReset, accept: acceptReset },
  { operation: CHANGE_PASSWORD, input: parsePassword, accept: acceptPassword },
  { operation: LIST_TASKS, input: parseList, accept: acceptTasks },
  { operation: GET_STATS, input: parseEmpty, accept: acceptStats },
  { operation: GET_TASK, input: parseTaskPath, accept: acceptTask },
  { operation: CREATE_TASK, input: parseCreate, accept: acceptCreated },
  { operation: UPDATE_TASK, input: parseUpdate, accept: acceptTask },
  { operation: DELETE_TASK, input: parseTaskPath, accept: acceptDeleted },
  { operation: GET_PROFILE, input: parseEmpty, accept: acceptProfile },
  { operation: UPDATE_PROFILE, input: parseProfile, accept: acceptProfile },
] as const;

/** 등록 행에서 작업별로 고정되는 입력과 반환값 */
interface Contract<TOperation, TRow = (typeof OPERATION_POLICIES)[number]> {
  /** 해당 작업이 직접 받는 입력 */
  input: TRow extends { operation: TOperation; input: (request: infer TInput) => RequestParts }
    ? TInput & ReservedOptions
    : never;
  /** 해당 응답 판정을 통과한 값 */
  data: TRow extends { operation: TOperation; accept: (...args: never[]) => infer TData } ? TData : never;
}

/** 등록 행의 실행 권한 */
interface Policy<TOperation> {
  /** 승인된 입력만 선택 */
  input: (request: Contract<TOperation>['input']) => RequestParts;
  /** 화면에 전달할 값만 선택 */
  accept: (reply: HttpReply, request: RequestParts) => Contract<TOperation>['data'];
}

/** 요청 본문 대신 캐시에 보관할 호출 식별과 신원 취소 신호 */
interface WriteInvocation {
  /** 동시 호출 구분 */
  invocation: symbol;
  /** 요청 시작 시점의 신원 */
  signal: AbortSignal;
}

/** 쓰기 호출자에게 노출할 상태와 명령 */
interface PostResult<TOperation> {
  /** 등록한 작업의 입력만 받는 비동기 실행 */
  mutateAsync: <TInput extends Contract<TOperation>['input']>(
    request: StrictRequest<Contract<TOperation>['input'], TInput>['fields'],
  ) => Promise<Contract<TOperation>['data']>;
  /** 진행 중 여부 */
  isPending: boolean;
  /** 마지막 오류 */
  error: unknown;
  /** 상태 초기화 */
  reset: () => void;
}

/**
 * @description 인자 유무와 무관하게 메서드와 등록된 객체 참조를 대조
 * @param operation - 호출자가 가져온 작업 상수
 * @param method - 파사드 메서드에 허용된 HTTP 방식
 * @returns 같은 객체의 입력·응답 판정 함수
 * @throws 미등록 또는 다른 방식의 작업 거절
 */
const getPolicy = <TOperation extends (typeof OPERATION_POLICIES)[number]['operation']>(
  operation: TOperation,
  method: 'GET' | 'POST',
): Policy<TOperation> => {
  const policy = OPERATION_POLICIES.find(
    (row): row is typeof row & Policy<TOperation> => row.operation === operation && row.operation.method === method,
  );
  if (!policy) throw new Error('Unregistered API operation');
  return policy;
};

/**
 * @description 라우터 컨텍스트의 현재 API 문맥 조회
 * @returns 현재 라우터 API 문맥
 * @throws 없음
 */
const useApiRouteContext = (): ApiRouteContext => {
  const router = useRouter();
  return router.options.context;
};

/**
 * @description 로더와 화면이 같은 키·전송 입력·응답 판정을 사용하는 조회 설정
 * @param context - 현재 라우터 문맥
 * @param operation - 등록된 조회 작업
 * @param request - 조회 입력
 * @param inlineError - 중앙 알람 생략 여부
 * @returns 공통 조회 설정
 * @throws 미등록 작업·입력 오류
 */
const getQueryOptions = <TOperation extends ReadOperation['operation']>(
  context: ApiRouteContext,
  operation: TOperation,
  request: Contract<TOperation>['input'],
  inlineError: boolean,
): UseQueryOptions<Contract<TOperation>['data'], unknown> => {
  const policy = getPolicy(operation, 'GET');
  const cacheKey = queryKey(operation, policy.input(request));

  /**
   * @description 캐시와 동일한 정규화 입력으로 현재 신원의 조회 실행
   * @param queryContext - Query 취소 신호
   * @returns 해당 작업의 응답 판정 결과
   * @throws 전송·취소·응답 판정 오류
   */
  const fetchOperation = async (queryContext: QueryFunctionContext): Promise<Contract<TOperation>['data']> => {
    const requestSignal = AbortSignal.any([queryContext.signal, context.identityChanges.getSignal()]);
    const requestParts = cacheKey[1] ?? {};
    const reply = await sendRequest(context, operation, requestParts, requestSignal);
    return policy.accept(reply, requestParts);
  };
  return { queryKey: cacheKey, meta: { inlineError }, queryFn: fetchOperation };
};

/**
 * @description 로더 전용 조회와 요청별 캐시 적재. 실패는 중앙 알람 없이 라우트 오류 화면이 표시
 * @param context - 현재 라우터 문맥
 * @param operation - 조회 작업
 * @param requestArgs - 해당 작업의 검색 조건 또는 대상 번호
 * @returns 없음
 * @throws 조회 실패 시 표시할 값만 담은 오류 계약, 미등록 작업 거절
 */
const loadData = async <
  TOperation extends ReadOperation['operation'],
  TInput extends Contract<TOperation>['input'] = Contract<TOperation>['input'],
>(
  context: ApiRouteContext,
  operation: TOperation,
  ...requestArgs: ReservedOptions extends Contract<TOperation>['input']
    ? [request?: StrictRequest<Contract<TOperation>['input'], TInput>['fields']]
    : [request: StrictRequest<Contract<TOperation>['input'], TInput>['fields']]
): Promise<void> => {
  const queryOptions = getQueryOptions(
    context,
    operation,
    requestArgs[0] ?? ({} as Contract<TOperation>['input']),
    true,
  );
  try {
    if (operation === GET_SESSION) await context.queryClient.fetchQuery({ ...queryOptions, staleTime: 0 });
    else await context.queryClient.ensureQueryData(queryOptions);
  } catch (error) {
    // 라우터가 로더 오류를 SSR 문서에 직렬화하므로 원시 오류 대신 화면에 표시할 값만 던진다.
    throw extractApiError(error);
  }
};

/**
 * @description 현재 라우터의 승인된 조회와 표시용 선택자 연결
 * @param operation - 조회 작업
 * @param requestArgs - 조회 입력과 활성 여부·선택자·오류 표시 위치
 * @returns 비서스펜스 조회 상태
 * @throws 미등록 작업·입력 오류
 */
const useGet = <
  TOperation extends ReadOperation['operation'],
  TSelected = Contract<TOperation>['data'],
  TInput extends Contract<TOperation>['input'] = Contract<TOperation>['input'],
>(
  operation: TOperation,
  ...requestArgs: ReservedOptions extends Contract<TOperation>['input']
    ? [
        request?: StrictRequest<Contract<TOperation>['input'], TInput>['fields'],
        overrides?: QueryOverrides<Contract<TOperation>['data'], TSelected>,
      ]
    : [
        request: StrictRequest<Contract<TOperation>['input'], TInput>['fields'],
        overrides?: QueryOverrides<Contract<TOperation>['data'], TSelected>,
      ]
): UseQueryResult<TSelected, unknown> => {
  const context = useApiRouteContext();
  const [request, overrides] = requestArgs;
  const queryOptions = getQueryOptions(
    context,
    operation,
    request ?? ({} as Contract<TOperation>['input']),
    overrides?.inlineError ?? false,
  );
  return useQuery<Contract<TOperation>['data'], unknown, TSelected>({
    ...queryOptions,
    enabled: overrides?.enabled,
    select: overrides?.select,
  });
};

/**
 * @description 현재 신원에 한정된 쓰기와 무효화·알림 처리
 * @param operation - 등록된 쓰기 작업
 * @param postOptions - 무효화·성공 알림·로딩·오류 표시 위치 선택
 * @returns 쓰기 명령과 진행 상태
 * @throws 미등록 작업 거절
 */
const usePost = <TOperation extends (typeof OPERATION_POLICIES)[number]['operation'] & { method: 'POST' }>(
  operation: TOperation,
  postOptions?: PostOptions,
): PostResult<TOperation> => {
  const context = useApiRouteContext();
  const policy = getPolicy(operation, 'POST');
  const { invalidateKeys, successMessage, showLoading = true, inlineError = false } = postOptions ?? {};
  const mutationMetaObj: MutationMetaValue = { showLoading, inlineError };
  // 뮤테이션 캐시에는 자격·본문 대신 호출별 식별자와 해당 신원의 취소 신호만 둔다.
  const pendingRequestsRef = useRef<Map<symbol, RequestParts> | null>(null);
  const mutation = useMutation<Contract<TOperation>['data'], unknown, WriteInvocation>({
    retry: false,
    networkMode: 'always',
    mutationFn: async ({ invocation, signal }) => {
      const request = pendingRequestsRef.current?.get(invocation);
      if (!request) throw new Error('Missing mutation request');
      pendingRequestsRef.current?.delete(invocation);
      const reply = await sendRequest(context, operation, request, signal);
      signal.throwIfAborted();
      return policy.accept(reply, request);
    },
    onSuccess: async (_result, { signal }) => {
      signal.throwIfAborted();
      if (invalidateKeys?.length)
        await Promise.all(
          invalidateKeys.map((cacheKey) => context.queryClient.invalidateQueries({ queryKey: cacheKey })),
        );
      signal.throwIfAborted();
      if (successMessage) context.notificationStore.getState().notifySuccess(successMessage);
    },
    meta: mutationMetaObj,
  });
  return {
    mutateAsync: async (request) => {
      const invocation = Symbol();
      const invocationObj: WriteInvocation = { invocation, signal: context.identityChanges.getSignal() };
      if (!pendingRequestsRef.current) pendingRequestsRef.current = new Map();
      pendingRequestsRef.current.set(invocation, policy.input(request));
      const savedValue = await mutation.mutateAsync(invocationObj).finally(() => {
        pendingRequestsRef.current?.delete(invocation);
        const cache = context.queryClient.getMutationCache();
        const settled = cache.find({ predicate: (entry) => entry.state.variables === invocationObj });
        if (settled) cache.remove(settled);
      });
      invocationObj.signal.throwIfAborted();
      return savedValue;
    },
    isPending: mutation.isPending,
    error: mutation.error,
    reset: mutation.reset,
  };
};

export type { PostOptions, PostResult, ProfileEdit, QueryOverrides, RetryKey };
export { loadData, useGet, usePost };
