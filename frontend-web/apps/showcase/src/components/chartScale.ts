/**
 * 파일명: src/components/chartScale.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: Canvas 막대 차트의 표시 폭·눈금·열 치수 계산
 */

/** 차트 계열 계약 */
interface ChartSeriesItem {
  /** 계열 이름 */
  label: string;
  /** 기간 순서에 맞춘 값 목록 */
  values: readonly number[];
}

/** 차트 그리기 치수 계약 */
interface ChartScale {
  /** 눈금 영역 폭 */
  plotWidth: number;
  /** 기간 한 칸 폭 */
  column: number;
  /** 눈금 간격 */
  step: number;
  /** 눈금 최댓값 */
  ceiling: number;
}

const HORIZONTAL_INSET = 64;
const GRID_INTERVALS = 5;

/**
 * @description 표시 폭과 계열을 그릴 수 있는 공통 막대·축 치수로 변환
 * @param logicalWidth - 논리 표시 폭
 * @param count - 기간 개수
 * @param valueList - 기간 순서에 맞춘 값 목록
 * @returns 그리기 가능한 치수, 폭이나 데이터가 없으면 미지정
 * @throws 없음
 */
const getChartScale = (logicalWidth: number, count: number, valueList: readonly number[]): ChartScale | undefined => {
  const plotWidth = logicalWidth - HORIZONTAL_INSET;
  if (plotWidth <= 0 || count === 0 || valueList.length === 0) return undefined;
  let maxValue = 0;
  for (let valueIndex = 0; valueIndex < count && valueIndex < valueList.length; valueIndex += 1) {
    maxValue = Math.max(maxValue, valueList[valueIndex]);
  }
  const targetMax = Math.max(1, maxValue / GRID_INTERVALS);
  const unit = 10 ** Math.floor(Math.log10(targetMax));
  let step = unit;
  if (targetMax > 5 * unit) step = 10 * unit;
  else if (targetMax > 2 * unit) step = 5 * unit;
  else if (targetMax > unit) step = 2 * unit;
  const column = plotWidth / count;
  return { plotWidth, column, step, ceiling: step * GRID_INTERVALS };
};

export type { ChartScale, ChartSeriesItem };
export { getChartScale };
