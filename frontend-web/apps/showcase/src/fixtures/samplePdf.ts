/**
 * 파일명: src/fixtures/samplePdf.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 네트워크 없이 전달하는 2페이지 PDF 데모 바이트
 */

const FIRST_PAGE_CONTENT =
  '0.04 0.40 0.35 rg 36 272 408 44 re f 0.22 0.62 0.51 rg 36 188 286 28 re f 36 140 345 28 re f 36 92 211 28 re f';
const SECOND_PAGE_CONTENT =
  '0.04 0.40 0.35 rg 36 272 408 44 re f 0.17 0.34 0.55 rg 36 68 74 152 re f 145 68 74 106 re f 254 68 74 180 re f 363 68 74 140 re f';

/**
 * @description 스트림 길이와 xref 위치를 명시한 로컬 PDF 바이트
 * @returns 2페이지 PDF 원문 바이트
 * @throws 없음
 */
const samplePdfBytes = (): Uint8Array => {
  const objectList = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 480 360] /Resources << >> /Contents 4 0 R >>',
    `<< /Length ${FIRST_PAGE_CONTENT.length} >>\nstream\n${FIRST_PAGE_CONTENT}\nendstream`,
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 480 360] /Resources << >> /Contents 6 0 R >>',
    `<< /Length ${SECOND_PAGE_CONTENT.length} >>\nstream\n${SECOND_PAGE_CONTENT}\nendstream`,
  ];
  let document = '%PDF-1.4\n';
  const offsetList = ['0000000000 65535 f \n'];
  for (const [index, object] of objectList.entries()) {
    offsetList.push(`${String(document.length).padStart(10, '0')} 00000 n \n`);
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  document += `xref\n0 ${offsetList.length}\n${offsetList.join('')}trailer\n<< /Size ${offsetList.length} /Root 1 0 R >>\nstartxref\n${document.length}\n%%EOF\n`;
  return new TextEncoder().encode(document);
};

export { samplePdfBytes };
