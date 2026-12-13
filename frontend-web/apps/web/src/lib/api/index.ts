/**
 * 파일명: src/lib/api/index.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 화면과 로더가 소비하는 세 가지 API 파사드
 */

import type { QueryKey, UseQueryOptions, UseQueryResult } from '@tanstack/react-query';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useRef } from 'react';
import { landingMembershipOptions } from '../../features/auth/sessionQuery';
import type { ApiRouteContext, MutationRequestFactory } from './client';
import {
  createChangePasswordWebMutation,
  createForgotPasswordWebMutation,
  createLoginWebMutation,
  createLogoutWebMutation,
  createResetPasswordWebMutation,
  createRevokeAllWebMutation,
  createSignupWebMutation,
} from './client';
import * as operations from './generated/@tanstack/react-query.gen';
import type { Client } from './generated/client';

/** SDK 설정과 쿼리 실행 권한은 파사드에서만 소유 */
interface ReservedOptions {
  /** 요청별 클라이언트 */
  client?: never;
  /** 네트워크 전송 구현 */
  fetch?: never;
  /** 고정 BFF 주소 */
  baseUrl?: never;
  /** 생성 HTTP 방식 */
  method?: never;
  /** 생성 조회 함수 */
  queryFn?: never;
  /** 생성 캐시 키 */
  queryKey?: never;
}

/** 생성 SDK의 업무 입력과 전송 제어 옵션 분리 */
interface RequestShape<TOperation> {
  /** 해당 작업이 선언한 본문·경로·질의와 멱등 키 */
  fields: {
    [Field in keyof TOperation as Field extends 'body' | 'path' | 'query' ? Field : never]: TOperation[Field];
  } & ReservedOptions & {
      /** 생성 스키마에서 명시한 멱등 헤더만 승인 */
      headers?: TOperation extends { headers?: infer THeaders }
        ? 'Idempotency-Key' extends keyof THeaders
          ? { 'Idempotency-Key'?: THeaders['Idempotency-Key'] }
          : never
        : never;
    };
}

/** 요청 객체의 간접 전달에서도 업무 필드 밖의 키를 차단 */
interface StrictRequest<TBase, TInput> {
  /** 추가 키와 승인하지 않은 헤더를 허용하지 않는 호출 값 */
  fields: TInput & {
    [Field in keyof TInput as Field extends keyof TBase ? never : Field]: never;
  } & {
    /** 허용되지 않은 요청 헤더 차단 */
    headers?: TInput extends { headers?: infer THeaders }
      ? { [Field in keyof THeaders]: Field extends 'Idempotency-Key' ? THeaders[Field] : never }
      : never;
  };
}

/** 타입 소거 뒤에도 전달할 수 있는 요청 데이터의 경계 */
interface RequestInput {
  /** 요청 본문 */
  body?: unknown;
  /** 생성 경로 매개변수 */
  path?: unknown;
  /** 생성 조회 매개변수 */
  query?: unknown;
  /** 승인 멱등 키 */
  headers?: { 'Idempotency-Key'?: unknown };
}

/** BFF가 제공하는 작업별 입력 종류와 화면 오류 소유권 */
interface OperationPolicy {
  /** 경로 식별자 사용 여부 */
  hasPath?: boolean;
  /** 목록 조회 조건 사용 여부 */
  hasQuery?: boolean;
  /** 생성 요청 본문 사용 여부 */
  hasBody?: boolean;
  /** 멱등 키 허용 여부 */
  hasIdempotencyKey?: boolean;
  /** 해당 화면 오류 패널 사용 여부 */
  inlineError?: boolean;
}

// 이름 문자열이 아닌 실제 생성 팩토리로 조회하여 압축 빌드에서도 동일 정책을 적용한다.
const OPERATION_POLICIES = new Map<object, OperationPolicy>([
  [landingMembershipOptions, {}],
  [createLoginWebMutation, { hasBody: true }],
  [createChangePasswordWebMutation, { hasBody: true }],
  [createForgotPasswordWebMutation, { hasBody: true }],
  [createResetPasswordWebMutation, { hasBody: true }],
  [operations.listDataTemplatesApiV1DashboardGetOptions, { hasQuery: true, inlineError: true }],
  [operations.getDataTemplateDetailApiV1DashboardDataIdGetOptions, { hasPath: true, inlineError: true }],
  [operations.dataTemplateStatsApiV1DashboardStatsGetOptions, { inlineError: true }],
  [operations.getMyProfileApiV1ProfileMeGetOptions, { inlineError: true }],
  [operations.createDataTemplateApiV1DashboardPostMutation, { hasBody: true, hasIdempotencyKey: true }],
  [operations.updateDataTemplateApiV1DashboardDataIdUpdatePostMutation, { hasBody: true, hasPath: true }],
  [operations.deleteDataTemplateApiV1DashboardDataIdDeletePostMutation, { hasPath: true }],
  [operations.updateMyProfileApiV1ProfileMeUpdatePostMutation, { hasBody: true }],
  [operations.signupApiV1AuthSignupPostMutation, { hasBody: true, hasIdempotencyKey: true }],
  [createSignupWebMutation, { hasBody: true, hasIdempotencyKey: true }],
  [createLogoutWebMutation, {}],
  [createRevokeAllWebMutation, {}],
]);

/**
 * @description 생성 키와 SDK 옵션 생성 전 해당 작업의 입력만 투영
 * @param input - 호출자가 제공한 업무 값
 * @param client - 현재 요청에 귀속된 클라이언트
 * @param policy - 호출할 작업의 입력 제약
 * @returns 승인 입력과 요청별 클라이언트
 * @throws 미등록 작업에 입력을 전달하면 요청 전에 거절
 */
const projectRequest = <TOperation>(
  input: RequestInput | undefined,
  client: Client,
  policy?: OperationPolicy,
): TOperation => {
  if (!policy && input !== undefined) throw new Error('Unregistered API operation');
  const requestObj: RequestInput & { client: Client } = { client };
  if (policy?.hasPath && input?.path !== undefined) requestObj.path = input.path;
  if (policy?.hasQuery && input?.query !== undefined) requestObj.query = input.query;
  if (policy?.hasBody && input?.body !== undefined) requestObj.body = input.body;
  if (policy?.hasIdempotencyKey) {
    const idempotencyKey = input?.headers?.['Idempotency-Key'];
    if (typeof idempotencyKey === 'string') requestObj.headers = { 'Idempotency-Key': idempotencyKey };
  }
  return requestObj as TOperation;
};

/** 조회 훅의 허용 재정의 */
interface QueryOverrides<TQueryFnData, TSelected> extends ReservedOptions {
  /** 조건부 조회 여부 */
  enabled?: boolean;
  /** 조회 결과 변환 */
  select?: (queryData: TQueryFnData) => TSelected;
}

/** 뮤테이션 허용 옵션 */
interface PostOptions extends ReservedOptions {
  /** 성공 후 무효화할 캐시 키 목록 */
  invalidateKeys?: QueryKey[];
  /** 성공 알림 문구 */
  successMessage?: string;
  /** 동시 로딩 표시 여부 */
  showLoading?: boolean;
  /** 공통 오류 알람 생략 여부 */
  silentError?: boolean;
}

/** 공용 뮤테이션 메타 값 */
interface MutationMetaValue {
  /** 메타 확장 키 */
  [metaKey: string]: unknown;
  /** 동시 로딩 표시 여부 */
  showLoading: boolean;
  /** 공통 오류 알람 생략 여부 */
  silentError: boolean;
}

/** 뮤테이션 호출 계약 */
interface PostResult<TData, TError, TOperation> {
  /** 클라이언트가 주입되는 본문·경로·질의·승인 헤더만 받는 비동기 실행 */
  mutateAsync: <TInput extends RequestShape<TOperation>['fields']>(
    request: StrictRequest<RequestShape<TOperation>['fields'], TInput>['fields'],
  ) => Promise<TData>;
  /** 진행 중 여부 */
  isPending: boolean;
  /** 마지막 오류 */
  error: TError | null;
  /** 상태 초기화 */
  reset: () => void;
}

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
 * @description 로더 전용 생성 옵션 사전 조회와 캐시 적재
 * @param context - 라우터 요청 컨텍스트
 * @param optionsFactory - 클라이언트를 주입할 생성 옵션 팩토리
 * @param requestArgs - 생성 작업에 바인딩할 요청 값
 * @returns 없음
 * @throws 조회 실패 시 네트워크 또는 권한 예외 전파
 */
const loadData = async <
  TParams extends object,
  TQueryFnData,
  TError,
  TData,
  TQueryKey extends QueryKey,
  TInput extends RequestShape<TParams>['fields'] = RequestShape<TParams>['fields'],
>(
  context: ApiRouteContext,
  optionsFactory: (options: TParams) => UseQueryOptions<TQueryFnData, TError, TData, TQueryKey>,
  ...requestArgs: ReservedOptions extends RequestShape<TParams>['fields']
    ? [requestParams?: StrictRequest<RequestShape<TParams>['fields'], TInput>['fields']]
    : [requestParams: StrictRequest<RequestShape<TParams>['fields'], TInput>['fields']]
): Promise<void> => {
  const policy = OPERATION_POLICIES.get(optionsFactory);
  const queryOptions = optionsFactory(projectRequest<TParams>(requestArgs[0], context.apiClient, policy));
  await context.queryClient.ensureQueryData({
    ...queryOptions,
    meta: policy?.inlineError ? { ...queryOptions.meta, inlineError: true } : queryOptions.meta,
  });
};

/**
 * @description 화면 조회 훅에 라우터 클라이언트를 자동 주입
 * @param optionsFactory - 클라이언트를 주입할 생성 옵션 팩토리
 * @param requestArgs - 작업의 요청 값과 허용된 enabled·select 재정의
 * @returns 비서스펜스 조회 결과
 * @throws 미등록 조회에 요청 값을 전달하면 거절
 */
const useGet = <
  TParams extends object,
  TQueryFnData,
  TError,
  TData,
  TQueryKey extends QueryKey,
  TSelected = TData,
  TInput extends RequestShape<TParams>['fields'] = RequestShape<TParams>['fields'],
>(
  optionsFactory: (options: TParams) => UseQueryOptions<TQueryFnData, TError, TData, TQueryKey>,
  ...requestArgs: ReservedOptions extends RequestShape<TParams>['fields']
    ? [
        requestParams?: StrictRequest<RequestShape<TParams>['fields'], TInput>['fields'],
        queryOverrides?: QueryOverrides<TQueryFnData, TSelected>,
      ]
    : [
        requestParams: StrictRequest<RequestShape<TParams>['fields'], TInput>['fields'],
        queryOverrides?: QueryOverrides<TQueryFnData, TSelected>,
      ]
): UseQueryResult<TSelected, TError> => {
  const apiContext = useApiRouteContext();
  const [requestParams, queryOverrides] = requestArgs;
  const policy = OPERATION_POLICIES.get(optionsFactory);
  const queryOptions = optionsFactory(projectRequest<TParams>(requestParams, apiContext.apiClient, policy));
  return useQuery<TQueryFnData, TError, TSelected, TQueryKey>({
    ...queryOptions,
    meta: policy?.inlineError ? { ...queryOptions.meta, inlineError: true } : queryOptions.meta,
    enabled: queryOverrides?.enabled ?? queryOptions.enabled,
    select: queryOverrides?.select,
  });
};

/**
 * @description 모든 쓰기 뮤테이션에 라우터 클라이언트·캐시 무효화·알림을 자동 주입
 * @param mutationFactory - 클라이언트를 주입할 생성 뮤테이션 팩토리
 * @param postOptions - 무효화 키·성공 알림·로딩·오류 알람 옵션
 * @returns 타입이 좁혀진 뮤테이션 호출 계약
 * @throws 없음
 */
const usePost = <TData, TError, TOperation>(
  mutationFactory: MutationRequestFactory<TData, TError, TOperation>,
  postOptions?: PostOptions,
): PostResult<TData, TError, TOperation> => {
  const apiContext = useApiRouteContext();
  const { invalidateKeys, successMessage, showLoading = true, silentError = false } = postOptions ?? {};
  const mutationMetaObj: MutationMetaValue = { showLoading, silentError };
  const policy = OPERATION_POLICIES.get(mutationFactory);
  // 캐시에는 호출별 식별자만 전달하고 SDK에 넘긴 본문은 즉시 참조 해제한다.
  const pendingRequestsRef = useRef<Map<symbol, TOperation> | null>(null);
  const mutation = useMutation<TData, TError, symbol>({
    retry: false,
    networkMode: 'always',
    mutationFn: async (invocation) => {
      const request = pendingRequestsRef.current?.get(invocation);
      if (!request) throw new Error('Missing mutation request');
      pendingRequestsRef.current?.delete(invocation);
      const runMutation = mutationFactory({ client: apiContext.apiClient }).mutationFn;
      if (!runMutation) throw new Error('Mutation factory must provide mutationFn');
      return runMutation(request, {
        client: apiContext.queryClient,
        meta: mutationMetaObj,
      });
    },
    onSuccess: async () => {
      if (invalidateKeys?.length) {
        await Promise.all(invalidateKeys.map((queryKey) => apiContext.queryClient.invalidateQueries({ queryKey })));
      }
      if (successMessage) apiContext.notificationStore.getState().notifySuccess(successMessage);
    },
    meta: mutationMetaObj,
  });
  return {
    /** @description 동시 실행별로 입력을 한 번만 전달하고 해당 캐시 항목만 폐기 */
    mutateAsync: async (request) => {
      if (!policy) throw new Error('Unregistered API operation');
      const invocation = Symbol();
      const projectedRequest = projectRequest<TOperation>(request, apiContext.apiClient, policy);
      if (!pendingRequestsRef.current) pendingRequestsRef.current = new Map();
      pendingRequestsRef.current.set(invocation, projectedRequest);
      return mutation.mutateAsync(invocation).finally(() => {
        pendingRequestsRef.current?.delete(invocation);
        const cache = apiContext.queryClient.getMutationCache();
        const settled = cache.find({ predicate: (entry) => entry.state.variables === invocation });
        if (settled) cache.remove(settled);
      });
    },
    isPending: mutation.isPending,
    error: mutation.error,
    reset: mutation.reset,
  };
};

export type { PostOptions, PostResult, QueryOverrides };
export { loadData, useGet, usePost };
