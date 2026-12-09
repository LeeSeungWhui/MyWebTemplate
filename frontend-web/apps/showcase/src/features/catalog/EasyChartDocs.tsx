/**
 * 파일명: src/features/catalog/EasyChartDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 기간과 계열의 값을 키보드·포인터로 탐색하는 Canvas 막대 차트 예제
 */

import { EasyChart } from '../../components/EasyChart';
import { chartSeries, months } from '../../fixtures/overview';

/** @description 기간과 계열의 값을 키보드·포인터로 탐색하는 Canvas 막대 차트 예제 */
function EasyChartDocs() {
  return <EasyChart title="카탈로그 차트" labels={months} series={chartSeries} />;
}

export { EasyChartDocs };
