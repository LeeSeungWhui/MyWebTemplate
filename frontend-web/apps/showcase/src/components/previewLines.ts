/**
 * 파일명: src/components/previewLines.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 편집기 원문의 미리보기 줄 분해
 */

/** 미리보기 줄 계약 */
interface PreviewLine {
  /** 안정 줄 식별자 */
  id: string;
  /** 줄 표시 종류 */
  kind: 'heading' | 'list' | 'text';
  /** 줄 원문 */
  content: string;
}

/**
 * @description 줄 원문을 종류와 안정 식별자가 있는 미리보기 줄 목록으로 분해
 * @param sourceText - 분해할 편집기 원문
 * @returns 안정 식별자를 가진 줄 목록
 * @throws 없음
 */
const parsePreviewLines = (sourceText: string): PreviewLine[] => {
  const lineTextList = sourceText.split('\n');
  const lineList: PreviewLine[] = [];
  let offset = 0;
  for (const lineText of lineTextList) {
    if (lineText.startsWith('# ')) lineList.push({ id: `line-${offset}`, kind: 'heading', content: lineText.slice(2) });
    else if (lineText.startsWith('- '))
      lineList.push({ id: `line-${offset}`, kind: 'list', content: lineText.slice(2) });
    else if (lineText) lineList.push({ id: `line-${offset}`, kind: 'text', content: lineText });
    offset += lineText.length + 1;
  }
  return lineList;
};

export type { PreviewLine };
export { parsePreviewLines };
