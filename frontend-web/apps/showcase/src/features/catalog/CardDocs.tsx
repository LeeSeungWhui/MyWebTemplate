/**
 * 파일명: src/features/catalog/CardDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 제목이 있는 콘텐츠 영역과 펼칠 수 있는 세부 정보 예제
 */

import { Card } from '../../components/Card';

/** @description 제목이 있는 콘텐츠 영역과 펼칠 수 있는 세부 정보 예제 */
function CardDocs() {
  return (
    <Card title="작업 인수인계">
      <p className="text-sm text-muted">완료된 업무와 다음 작업을 한 곳에 모아 둡니다.</p>
      <details className="mt-3">
        <summary className="min-h-8 cursor-pointer text-sm font-semibold text-accent">
          인수인계 세부 내용
        </summary>
        <p className="text-sm text-content">검토 결과를 확인한 다음 작업 문서를 전달하세요.</p>
      </details>
    </Card>
  );
}

export { CardDocs };
