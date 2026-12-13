/**
 * 파일명: src/lib/api/client.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 라우터별 SDK 전송 경계와 BFF 세션·인증 조작 팩토리
 */

import type { QueryClient, UseMutationOptions } from '@tanstack/react-query';
import { createIsomorphicFn } from '@tanstack/react-start';
import { appendResponseHeader, getRequest, setResponseStatus } from '@tanstack/react-start/server';
import type { StoreApi } from 'zustand/vanilla';
import { forwardBff } from '../../server/bffTransport.server';
import type { IdentityChanges } from '../auth/session';
import type { NotificationState } from '../ui/notificationStore';
import { type Client, createClient } from './generated/client';
import {
  changePasswordApiV1AuthPasswordChangePost,
  completePasswordResetApiV1AuthPasswordResetCompletePost2,
  requestPasswordResetApiV1AuthPasswordResetRequestPost3,
  signupApiV1AuthSignupPost,
} from './generated/sdk.gen';
import type {
  AuthSignupRequest,
  AuthSignupResponse,
  PasswordChangeRequest,
  PasswordChangeResponse,
  PasswordResetCompleteRequest,
  PasswordResetCompleteResponse,
  PasswordResetRequest,
  PasswordResetRequestResponse,
} from './generated/types.gen';

const SDK_BASE = 'http://sdk.invalid/api/bff';

/** 라우터 공용 API 문맥 */
interface ApiRouteContext {
  /** 요청별 Query 캐시 */
  queryClient: QueryClient;
  /** 요청별 생성 SDK */
  apiClient: Client;
  /** 신원 변경 통지 */
  identityChanges: IdentityChanges;
  /** 요청 트리 알림 스토어 */
  notificationStore: StoreApi<NotificationState>;
}

/** 웹 세션 표시 값 */
interface WebSessionValue {
  /** 현재 세션 상태 */
  session: 'member' | 'guest' | 'unavailable';
}

/** 로그인 자격 계약 */
interface LoginCredentials {
  /** 로그인 아이디 */
  username: string;
  /** 로그인 비밀번호 */
  password: string;
  /** 로그인 유지 여부 */
  rememberMe: boolean;
}

/** 생성 SDK 변수에 주입하는 클라이언트 문맥 */
interface ApiMutationContext {
  /** 요청별 생성 SDK */
  client: Client;
}

/** 로그인 뮤테이션 호출 계약 */
interface WebLoginCall {
  /** 로그인 자격 */
  body: LoginCredentials;
}

/** 로그아웃·전체 폐기 호출 계약 */
interface WebLogoutCall {
  /** 본문 없음 */
  body?: never;
}

/** 비밀번호 변경 뮤테이션 호출 계약 */
interface WebPasswordChangeCall {
  /** 비밀번호 변경 본문 */
  body: PasswordChangeRequest;
}

/** 가입 뮤테이션 호출 계약 */
interface WebSignupCall {
  /** 가입 본문 */
  body: AuthSignupRequest;
  /** 멱등 키 헤더 */
  headers?: {
    /** 동일 재시도 멱등 키 */
    'Idempotency-Key'?: string;
  };
}

/** 재설정 요청 뮤테이션 호출 계약 */
interface WebPasswordResetRequestCall {
  /** 재설정 요청 본문 */
  body: PasswordResetRequest;
}

/** 재설정 완료 뮤테이션 호출 계약 */
interface WebPasswordResetCompleteCall {
  /** 재설정 완료 본문 */
  body: PasswordResetCompleteRequest;
}

/** 생성 뮤테이션과 클라이언트 문맥을 잇는 팩토리 계약 */
interface MutationRequestFactory<TData, TError, TOperation> {
  /** 클라이언트 문맥을 주입한 뮤테이션 옵션 생성 */
  (_mutationContext: ApiMutationContext): UseMutationOptions<TData, TError, TOperation>;
}

/**
 * @description 생성 SDK가 건네는 Request를 그대로 단일 전송 경계로 전달
 * @param input - 생성 SDK 요청 객체
 * @param requestInit - Request가 아닌 입력의 초기화 값
 * @returns 업스트림 또는 BFF 응답
 * @throws 없음
 */
const apiFetch = (input: RequestInfo | URL, requestInit?: RequestInit): Promise<Response> => {
  if (input instanceof Request) return transport(input);
  return transport(new Request(input, { ...requestInit, method: 'GET' }));
};

/**
 * @description 실패 응답의 HTTP 상태와 정수 재시도 지연만 오류 봉투에 부착
 * @param error - 생성 SDK가 던진 JSON 오류 또는 전송 예외
 * @param errorResponse - 상태와 헤더를 읽을 실패 응답
 * @returns 상태가 부착된 오류 값
 * @throws 없음
 */
const attachHttpErrorInfo = (error: unknown, errorResponse: Response | undefined): unknown => {
  if (!errorResponse || error instanceof Error || error instanceof DOMException) return error;
  if (typeof error !== 'object' || error === null) return { httpStatus: errorResponse.status };
  const retryAfterHeader = errorResponse.headers.get('retry-after');
  const retryAfter = retryAfterHeader && /^\d+$/.test(retryAfterHeader) ? Number(retryAfterHeader) : undefined;
  return Object.assign({}, error, { httpStatus: errorResponse.status, retryAfter });
};

const transport = createIsomorphicFn()
  .server(async (request: Request): Promise<Response> => {
    const inboundRequest = getRequest();
    const bffResponse = await forwardBff(request, inboundRequest);
    const cookieList = bffResponse.headers.getSetCookie();
    if (cookieList.length) appendResponseHeader('set-cookie', cookieList);
    if (bffResponse.status === 503 && new URL(inboundRequest.url).pathname !== '/') {
      setResponseStatus(503);
    }
    return bffResponse;
  })
  .client(async (request: Request): Promise<Response> => {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return Response.json(
        {
          status: false,
          message: '요청을 처리하지 못했습니다.',
          code: 'BFF_405',
          requestId: null,
        },
        { status: 405, headers: { 'cache-control': 'private, no-store' } },
      );
    }
    const { pathname, search } = new URL(request.url);
    const requestBody = request.body ? await request.arrayBuffer() : undefined;
    return fetch(pathname + search, {
      method: request.method,
      headers: request.headers,
      body: requestBody,
      signal: request.signal,
      credentials: 'same-origin',
      redirect: 'error',
    });
  });

/**
 * @description 쿠키나 토큰을 설정 및 캐시 키에 넣지 않는 개별 SDK 인스턴스 생성
 * @returns 요청별 생성 SDK
 * @throws 없음
 */
const createApiClient = (): Client => {
  const apiClient = createClient({
    baseUrl: SDK_BASE,
    fetch: apiFetch,
  });
  apiClient.interceptors.error.use(attachHttpErrorInfo);
  return apiClient;
};

/**
 * @description 세션 발급이 확정된 로그인만 성공으로 처리
 * @param client - 요청별 생성 SDK
 * @param credentials - 로그인 자격
 * @returns 없음
 * @throws 인증·통신 실패 또는 잘못된 성공 응답
 */
const loginWeb = async (client: Client, credentials: LoginCredentials): Promise<void> => {
  const { response: loginResponse } = await client.post({
    url: '/auth/login',
    body: credentials,
    headers: { 'Content-Type': 'application/json' },
    throwOnError: true,
  });
  if (loginResponse.status !== 204) throw new Error('Unexpected login response');
};

/**
 * @description 인증 자격이 아닌 현재 세션의 존재만 반환
 * @param client - 요청별 생성 SDK
 * @param signal - 취소 신호
 * @returns 현재 세션 상태
 * @throws 없음
 */
const readWebSession = async (client: Client, signal: AbortSignal): Promise<WebSessionValue['session']> => {
  const { data: sessionPayload, response: sessionResponse } = await client.get<{ 200: { authenticated: boolean } }>({
    url: '/auth/session',
    signal,
  });
  if (!sessionResponse?.ok || typeof sessionPayload?.authenticated !== 'boolean') return 'unavailable';
  return sessionPayload.authenticated ? 'member' : 'guest';
};

/**
 * @description 저장소 폐기 성공 여부만 소비하는 Web 로그아웃
 * @param client - 요청별 생성 SDK
 * @returns 없음
 * @throws 세션 폐기 실패 또는 잘못된 성공 응답
 */
const logoutWeb = async (client: Client): Promise<void> => {
  const { response: logoutResponse } = await client.post({ url: '/auth/logout', throwOnError: true });
  if (logoutResponse.status !== 204) throw new Error('Unexpected logout response');
};

/**
 * @description 로그인 세션을 발급하는 뮤테이션 팩토리
 * @param _mutationContext - 주입된 클라이언트 문맥
 * @returns 로그인 뮤테이션 옵션
 * @throws 없음
 */
const createLoginWebMutation = (
  _mutationContext: ApiMutationContext,
): UseMutationOptions<void, unknown, WebLoginCall & ApiMutationContext> => ({
  mutationFn: async (request) => loginWeb(request.client, request.body),
});

/**
 * @description 현재 세션을 폐기하는 뮤테이션 팩토리
 * @param _mutationContext - 주입된 클라이언트 문맥
 * @returns 로그아웃 뮤테이션 옵션
 * @throws 없음
 */
const createLogoutWebMutation = (
  _mutationContext: ApiMutationContext,
): UseMutationOptions<void, unknown, WebLogoutCall & ApiMutationContext> => ({
  mutationFn: async (request) => logoutWeb(request.client),
});

/**
 * @description 전체 세션 폐기 HTTP 상태를 반환하는 뮤테이션 팩토리
 * @param _mutationContext - 주입된 클라이언트 문맥
 * @returns 전체 폐기 뮤테이션 옵션
 * @throws 없음
 */
const createRevokeAllWebMutation = (
  _mutationContext: ApiMutationContext,
): UseMutationOptions<number, unknown, WebLogoutCall & ApiMutationContext> => ({
  mutationFn: async (request) => {
    const { response: revokeResponse } = await request.client.post({ url: '/auth/revoke-all', throwOnError: true });
    if (revokeResponse.status !== 204) throw new Error('Unexpected revocation response');
    return revokeResponse.status;
  },
});

/**
 * @description 멱등 가입 본문을 생성 SDK로 전송하는 뮤테이션 팩토리
 * @param _mutationContext - 주입된 클라이언트 문맥
 * @returns 가입 뮤테이션 옵션
 * @throws 가입 실패 시 생성 SDK 오류 전파
 */
const createSignupWebMutation = (
  _mutationContext: ApiMutationContext,
): UseMutationOptions<AuthSignupResponse, unknown, WebSignupCall & ApiMutationContext> => ({
  mutationFn: async (request) => {
    const { data: signupResponse } = await signupApiV1AuthSignupPost({
      client: request.client,
      body: request.body,
      headers: request.headers,
      throwOnError: true,
    });
    return signupResponse;
  },
});

/**
 * @description 재설정 요청 본문을 생성 SDK로 전송하는 뮤테이션 팩토리
 * @param _mutationContext - 주입된 클라이언트 문맥
 * @returns 재설정 요청 뮤테이션 옵션
 * @throws 요청 실패 시 생성 SDK 오류 전파
 */
const createForgotPasswordWebMutation = (
  _mutationContext: ApiMutationContext,
): UseMutationOptions<PasswordResetRequestResponse, unknown, WebPasswordResetRequestCall & ApiMutationContext> => ({
  mutationFn: async (request) => {
    const { data: resetRequestResponse } = await requestPasswordResetApiV1AuthPasswordResetRequestPost3({
      client: request.client,
      body: request.body,
      throwOnError: true,
    });
    return resetRequestResponse;
  },
});

/**
 * @description 재설정 완료 본문을 생성 SDK로 전송하는 뮤테이션 팩토리
 * @param _mutationContext - 주입된 클라이언트 문맥
 * @returns 재설정 완료 뮤테이션 옵션
 * @throws 완료 실패 시 생성 SDK 오류 전파
 */
const createResetPasswordWebMutation = (
  _mutationContext: ApiMutationContext,
): UseMutationOptions<PasswordResetCompleteResponse, unknown, WebPasswordResetCompleteCall & ApiMutationContext> => ({
  mutationFn: async (request) => {
    const { data: resetCompleteResponse } = await completePasswordResetApiV1AuthPasswordResetCompletePost2({
      client: request.client,
      body: request.body,
      throwOnError: true,
    });
    return resetCompleteResponse;
  },
});

/**
 * @description 비밀번호 변경 본문을 생성 SDK로 전송하는 뮤테이션 팩토리
 * @param _mutationContext - 주입된 클라이언트 문맥
 * @returns 비밀번호 변경 뮤테이션 옵션
 * @throws 변경 실패 시 생성 SDK 오류 전파
 */
const createChangePasswordWebMutation = (
  _mutationContext: ApiMutationContext,
): UseMutationOptions<PasswordChangeResponse, unknown, WebPasswordChangeCall & ApiMutationContext> => ({
  mutationFn: async (request) => {
    const { data: passwordChangeResponse } = await changePasswordApiV1AuthPasswordChangePost({
      client: request.client,
      body: request.body,
      throwOnError: true,
    });
    return passwordChangeResponse;
  },
});

export type {
  ApiMutationContext,
  ApiRouteContext,
  LoginCredentials,
  MutationRequestFactory,
  WebLoginCall,
  WebLogoutCall,
  WebPasswordChangeCall,
  WebPasswordResetCompleteCall,
  WebPasswordResetRequestCall,
  WebSessionValue,
  WebSignupCall,
};
export {
  createApiClient,
  createChangePasswordWebMutation,
  createForgotPasswordWebMutation,
  createLoginWebMutation,
  createLogoutWebMutation,
  createResetPasswordWebMutation,
  createRevokeAllWebMutation,
  createSignupWebMutation,
  loginWeb,
  logoutWeb,
  readWebSession,
};
