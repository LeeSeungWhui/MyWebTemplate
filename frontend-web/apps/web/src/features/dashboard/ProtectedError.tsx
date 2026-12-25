/**
 * 파일명: src/features/dashboard/ProtectedError.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 보호 화면의 로더 오류 표시와 재조회 경계
 */

import { Button } from '@myweb/ui/Button';
import { Link, useRouter } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import { describeApiError } from '../../lib/api/describeApiError.ts';
import { ErrorAlert } from '../../lib/ui/ErrorAlert.tsx';

/** 보호 오류 화면 계약 */
interface ProtectedErrorProps {
  /** 라우터가 전달한 원인 불명 오류 */
  error: unknown;
  /** 보호 셸 안에서 독립 본문으로 표시할지 여부 */
  standalone?: boolean;
}

/**
 * @description 서버 문구와 오류 코드·요청 ID를 표시하고 전체 새로고침 없이 라우터를 재조회하는 보호 화면
 * @param props - 라우터 오류와 독립 본문 표시 여부
 * @returns 다시 시도와 홈 이동을 제공하는 오류 화면
 * @throws 없음
 */
const ProtectedError = ({ error, standalone = false }: ProtectedErrorProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const router = useRouter();
  const [isRetrying, setIsRetrying] = useState(false);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 현재 경로의 세션 검사와 로더를 다시 실행
   * @returns 없음
   * @throws 없음
   */
  const handleRetry = async (): Promise<void> => {
    setIsRetrying(true);
    // 방문했던 화면까지 무효로 표시되면 돌아갈 때 대기 화면이 먼저 보이므로 기록을 비운다.
    router.clearCache();
    await router.invalidate();
    setIsRetrying(false);
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`grid w-full min-w-0 content-start gap-4 py-8 break-keep [&>*]:max-w-[38rem] ${
        standalone ? 'mx-auto max-w-shell px-5 tablet:px-8' : 'max-w-content'
      }`}
    >
      <h1 className="text-heading font-semibold">작업 공간을 열 수 없습니다.</h1>
      <ErrorAlert message={describeApiError(error)} />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="button" loading={isRetrying} onClick={handleRetry}>
          다시 시도
        </Button>
        <Link to="/" className="py-2 font-semibold text-accent underline">
          홈으로 이동
        </Link>
      </div>
    </main>
  );
};

export type { ProtectedErrorProps };
export { ProtectedError };
