/**
 * 파일명: src/components/EasyChart.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: Canvas2D 데모 차트와 마우스·키보드 데이터 탐색
 */

import { Button } from '@myweb/ui/Button';
import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import { type JSX, useEffect, useEffectEvent, useId, useRef } from 'react';
import { useImmer } from 'use-immer';
import { type ChartSeriesItem, getChartScale } from './chartScale.ts';

/** 차트 계약 */
interface EasyChartProps {
  /** 차트 제목 */
  title: string;
  /** 기간 이름 목록 */
  labels: readonly string[];
  /** 계열 목록 */
  series: readonly ChartSeriesItem[];
}

/** 차트 탐색 상태 계약 */
interface ChartState {
  /** 선택한 계열 위치 */
  seriesIndex: number;
  /** 선택한 기간 위치 */
  point: number;
}

const BOTTOM_PADDING = 36;
const PLOT_LEFT = 44;
const PLOT_RIGHT = 20;
const PLOT_TOP = 28;
const GRID_INTERVALS = 5;
const AXIS_NUMBER = new Intl.NumberFormat('ko-KR');

/**
 * @description 포인터와 키보드로 각 값과 계열을 탐색하는 Canvas 차트
 * @param props - 제목·기간·계열
 * @returns 테마와 픽셀 비율을 반영하는 막대 차트
 * @throws 없음
 */
const EasyChart = ({ title, labels, series }: EasyChartProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const captionId = useId();

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [chartState, updateChartState] = useImmer<ChartState>({ seriesIndex: 0, point: -1 });
  const activeSeries = series[chartState.seriesIndex];

  /* 4. 커스텀 훅 ================================================================================================================== */
  const viewportRef = useRef<HTMLDivElement>(null);
  const chartBoundsRef = useRef<DOMRectReadOnly | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  /* 5. 함수 ======================================================================================================================= */
  /** @description 현재 데이터·테마·논리 폭을 사용한 고해상도 Canvas 다시 그리기 */
  const draw = useEffectEvent((seriesEntry: ChartSeriesItem | undefined, periods: readonly string[], point: number) => {
    const canvas = canvasRef.current;
    const plot = canvas?.getContext('2d');
    if (!canvas || !plot) return;
    const bounds = chartBoundsRef.current;
    if (!bounds || bounds.width <= 0 || bounds.height <= PLOT_TOP + BOTTOM_PADDING) return;
    const { width: logicalWidth, height: logicalHeight } = bounds;
    const plotBottom = logicalHeight - BOTTOM_PADDING;
    const plotHeight = plotBottom - PLOT_TOP;
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(logicalWidth * ratio));
    const height = Math.max(1, Math.round(logicalHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    plot.setTransform(width / logicalWidth, 0, 0, height / logicalHeight, 0, 0);
    plot.clearRect(0, 0, logicalWidth, logicalHeight);
    if (!seriesEntry) return;
    const chartValues = seriesEntry.values;
    const scale = getChartScale(logicalWidth, periods.length, chartValues);
    if (!scale) return;
    const { plotWidth, column, step, ceiling } = scale;

    const palette = getComputedStyle(document.documentElement);
    const { fontFamily } = getComputedStyle(canvas);
    const muted = palette.getPropertyValue('--muted').trim();
    const accent = palette.getPropertyValue('--accent').trim();
    const highlight = palette.getPropertyValue('--accent-hover').trim();
    const content = palette.getPropertyValue('--content').trim();
    const surface = palette.getPropertyValue('--surface').trim();
    plot.strokeStyle = palette.getPropertyValue('--line').trim();
    plot.lineWidth = 1;
    plot.setLineDash([3, 4]);
    plot.font = `11px ${fontFamily}`;
    plot.textAlign = 'right';
    plot.textBaseline = 'middle';
    plot.fillStyle = muted;
    plot.beginPath();
    for (let tick = 0; tick <= GRID_INTERVALS; tick += 1) {
      const fraction = tick / GRID_INTERVALS;
      const axisY = plotBottom - plotHeight * fraction;
      plot.moveTo(PLOT_LEFT, axisY + 0.5);
      plot.lineTo(PLOT_LEFT + plotWidth, axisY + 0.5);
      plot.fillText(AXIS_NUMBER.format(step * tick), PLOT_LEFT - 8, axisY, PLOT_LEFT - 12);
    }
    plot.stroke();
    plot.setLineDash([]);
    plot.textAlign = 'center';

    const barWidth = Math.max(16, Math.min(96, column * 0.5));
    periods.forEach((periodLabel, pointIndex) => {
      const value = chartValues[pointIndex];
      const isSelected = pointIndex === point;
      const center = PLOT_LEFT + column * (pointIndex + 0.5);
      if (value !== undefined) {
        const barHeight = (value / ceiling) * plotHeight;
        const top = plotBottom - barHeight;
        const left = center - barWidth / 2;
        if (barHeight > 0) {
          plot.fillStyle = isSelected ? highlight : accent;
          plot.strokeStyle = content;
          plot.lineWidth = 2;
          if (typeof plot.roundRect === 'function') {
            plot.beginPath();
            plot.roundRect(left, top, barWidth, barHeight, [6, 6, 0, 0]);
            plot.fill();
            if (isSelected) plot.stroke();
          } else {
            plot.fillRect(left, top, barWidth, barHeight);
            if (isSelected) plot.strokeRect(left, top, barWidth, barHeight);
          }
          if (isSelected && barHeight >= 12) {
            plot.beginPath();
            plot.arc(center, top + 6, 3, 0, Math.PI * 2);
            plot.fillStyle = surface;
            plot.fill();
            plot.stroke();
          }
        }
        plot.font = `${isSelected ? 'bold ' : ''}12px ${fontFamily}`;
        plot.fillStyle = isSelected ? content : muted;
        plot.fillText(String(value), center, top - 9, column);
      }
      plot.font = `${isSelected ? 'bold 12px' : '11px'} ${fontFamily}`;
      plot.fillStyle = isSelected ? accent : muted;
      plot.fillText(periodLabel, center, plotBottom + 17, column);
    });
  });

  /** @description 문서 테마나 컨테이너가 바뀔 때 최신 차트 상태로 다시 그리기 */
  const drawLatest = useEffectEvent(() => draw(activeSeries, labels, chartState.point));

  /* 6. useEffect ================================================================================================================== */
  /** @description 뷰포트 너비·높이·픽셀 비율·테마 변경 감시와 화면 이탈 시 구독 정리 */
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    chartBoundsRef.current = viewport.getBoundingClientRect();
    let resize: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      resize = new ResizeObserver(([entry]) => {
        const previous = chartBoundsRef.current;
        const { width, height } = entry.contentRect;
        if (width === previous?.width && height === previous.height) return;
        chartBoundsRef.current = entry.contentRect;
        drawLatest();
      });
      resize.observe(viewport);
    }

    /**
     * @description 테마 변경·창 크기 변경 시 최신 크기로 다시 그리기
     * @returns 없음
     * @throws 없음
     */
    const handleRedraw = (): void => {
      drawLatest();
    };

    /**
     * @description 창 크기 변경 시 뷰포트 크기를 갱신한 뒤 다시 그리기
     * @returns 없음
     * @throws 없음
     */
    const handleResizeWindow = (): void => {
      chartBoundsRef.current = viewport.getBoundingClientRect();
      drawLatest();
    };
    const theme = matchMedia('(prefers-color-scheme: dark)');
    const themeObserver = new MutationObserver(handleRedraw);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    theme.addEventListener('change', handleRedraw);
    window.addEventListener('resize', handleResizeWindow);
    return () => {
      resize?.disconnect();
      themeObserver.disconnect();
      theme.removeEventListener('change', handleRedraw);
      window.removeEventListener('resize', handleResizeWindow);
    };
  }, []);

  /** @description 계열이나 선택된 기간이 바뀔 때 그리기 */
  useEffect(() => {
    draw(activeSeries, labels, chartState.point);
  }, [activeSeries, labels, chartState.point]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <figure
      aria-labelledby={captionId}
      className={`flex min-w-0 flex-wrap items-center justify-between gap-3 p-5 ${surfaceClassName}`}
    >
      <figcaption id={captionId} className="text-base font-semibold text-content">
        {title}
      </figcaption>
      <fieldset className="inline-flex flex-wrap gap-1 rounded-lg border border-line bg-surface-subtle p-1">
        <legend className="sr-only">차트 계열</legend>
        {series.map((entry, seriesIndex) => (
          <Button
            key={entry.label}
            type="button"
            aria-pressed={chartState.seriesIndex === seriesIndex}
            size="sm"
            tone="secondary"
            onClick={() => {
              updateChartState((draft) => {
                draft.seriesIndex = seriesIndex;
                draft.point = -1;
              });
            }}
          >
            {entry.label}
          </Button>
        ))}
      </fieldset>
      <div ref={viewportRef} className="w-full min-w-0 max-w-[60rem]">
        <canvas
          role="img"
          aria-label={title}
          ref={canvasRef}
          onPointerMove={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const geometry = chartBoundsRef.current;
            if (!geometry) return;
            const logicalWidth = geometry.width;
            const plotBottom = geometry.height - BOTTOM_PADDING;
            const plotWidth = logicalWidth - PLOT_LEFT - PLOT_RIGHT;
            if (bounds.width === 0 || bounds.height === 0 || plotWidth <= 0) return;
            const offset = ((event.clientX - bounds.left) / bounds.width) * logicalWidth - PLOT_LEFT;
            const pointerY = ((event.clientY - bounds.top) / bounds.height) * geometry.height;
            updateChartState((draft) => {
              draft.point =
                labels.length > 0 &&
                activeSeries?.values.length &&
                offset >= 0 &&
                offset < plotWidth &&
                pointerY >= PLOT_TOP &&
                pointerY <= plotBottom
                  ? Math.floor((offset * labels.length) / plotWidth)
                  : -1;
            });
          }}
          onPointerLeave={() => {
            updateChartState((draft) => {
              draft.point = -1;
            });
          }}
          width={1}
          height={1}
          className="block h-[16.25rem] w-full min-w-0 max-w-[60rem]"
        />
      </div>
      <fieldset className="flex basis-full flex-wrap gap-2">
        <legend className="sr-only">차트 값</legend>
        {labels.map((label, pointIndex) => (
          <Button
            key={label}
            type="button"
            aria-label={`${label}: ${activeSeries?.values[pointIndex] ?? '데이터 없음'}`}
            aria-pressed={chartState.point === pointIndex}
            size="sm"
            tone="secondary"
            onFocus={() => {
              updateChartState((draft) => {
                draft.point = pointIndex;
              });
            }}
            onBlur={() => {
              updateChartState((draft) => {
                draft.point = -1;
              });
            }}
            onClick={() => {
              updateChartState((draft) => {
                draft.point = pointIndex;
              });
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              updateChartState((draft) => {
                draft.point = -1;
              });
              event.stopPropagation();
            }}
          >
            {label}
          </Button>
        ))}
      </fieldset>
      <p role="status" className="min-h-5 basis-full text-sm text-muted">
        {labels[chartState.point] !== undefined && activeSeries
          ? `${labels[chartState.point]} · ${activeSeries.label} ${activeSeries.values[chartState.point] ?? '데이터 없음'}`
          : '막대 위에 마우스를 올리거나 기간 버튼을 선택해 주세요.'}
      </p>
    </figure>
  );
};

export { EasyChart };
