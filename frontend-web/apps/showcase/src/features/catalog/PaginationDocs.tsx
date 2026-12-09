/**
 * 파일명: src/features/catalog/PaginationDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 페이지 번호로 표시 행이 달라지고 양 끝에서 이동이 제한되는 예제
 */

import { Pagination } from '@myweb/ui/Pagination';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const pages = ['1. 오늘 작업 검토', '2. 이번 주 작업 정리', '3. 다음 일정 등록'];

/** @description 페이지 번호로 표시 행이 달라지고 양 끝에서 이동이 제한되는 예제 */
function PaginationDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ page: 1 }));
  const uiObj = uiRef.current;
  return (
    <div className="space-y-3">
      <p className="border-b border-line pb-3 text-sm text-content">{pages[ui.page - 1]}</p>
      <Pagination
        page={ui.page}
        totalPages={pages.length}
        label="예제 작업 페이지 이동"
        onPageChange={(page) => {
          uiObj.page = page;
        }}
      />
    </div>
  );
}

export { PaginationDocs };
