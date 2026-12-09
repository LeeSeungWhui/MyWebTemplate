/**
 * 파일명: src/components/EasyChart.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: Canvas2D 데모 차트와 마우스·키보드 데이터 탐색
 */

import { Button } from '@myweb/ui/Button';
import { surfaceClassName } from '@myweb/ui/Card';
import { useEffect, useEffectEvent, useId, useRef } from 'react';
import { useEasyObjRef } from '../lib/easy/useEasyObjRef';

type ChartSeries = { label: string; values: readonly number[] };
type EasyChartProps = { title: string; labels: readonly string[]; series: readonly ChartSeries[] };
const chartHeight = 260;
const plotLeft = 44;
const plotRight = 20;
const plotTop = 28;
const plotBottom = chartHeight - 36;
const horizontalInset = plotLeft + plotRight;
const plotHeight = plotBottom - plotTop;
const gridIntervals = 5;
const axisNumber = new Intl.NumberFormat('ko-KR');

/** @description 표시 폭과 계열을 그릴 수 있는 공통 막대·축 치수로 변환 */
function getChartScale(logicalWidth: number, count: number, values: readonly number[]) {
  const plotWidth = logicalWidth - horizontalInset;
  if (plotWidth <= 0 || count === 0 || values.length === 0) return;
  let max = 0;
  for (let index = 0; index < count && index < values.length; index += 1) {
    max = Math.max(max, values[index]);
  }
  const target = Math.max(1, max / gridIntervals);
  const unit = 10 ** Math.floor(Math.log10(target));
  let step = unit;
  if (target > 5 * unit) step = 10 * unit;
  else if (target > 2 * unit) step = 5 * unit;
  else if (target > unit) step = 2 * unit;
  const column = plotWidth / count;
  return { plotWidth, column, step, ceiling: step * gridIntervals };
}

/** @description 포인터와 키보드로 각 값과 계열을 탐색하는 Canvas 차트 */
function EasyChart({ title, labels, series }: EasyChartProps) {
  const captionId = useId();
  const viewportRef = useRef<HTMLDivElement>(null);
  const chartWidthRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ui, uiRef] = useEasyObjRef(() => ({ seriesIndex: 0, point: -1 }));
  const uiObj = uiRef.current;
  const active = series[ui.seriesIndex];

  /** @description 현재 데이터·테마·논리 폭을 사용한 고해상도 Canvas 다시 그리기 */
  const draw = useEffectEvent(
    (seriesEntry: ChartSeries | undefined, periods: readonly string[], point: number) => {
      const canvas = canvasRef.current;
      const plot = canvas?.getContext('2d');
      if (!canvas || !plot) return;
      const logicalWidth = chartWidthRef.current;
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(logicalWidth * ratio));
      const height = Math.round(chartHeight * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const scaleX = logicalWidth > 0 ? width / logicalWidth : 1;
      plot.setTransform(scaleX, 0, 0, height / chartHeight, 0, 0);
      plot.clearRect(0, 0, logicalWidth || width, chartHeight);
      if (!seriesEntry) return;
      const { values } = seriesEntry;
      const scale = getChartScale(logicalWidth, periods.length, values);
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
      for (let tick = 0; tick <= gridIntervals; tick += 1) {
        const fraction = tick / gridIntervals;
        const y = plotBottom - plotHeight * fraction;
        plot.moveTo(plotLeft, y + 0.5);
        plot.lineTo(plotLeft + plotWidth, y + 0.5);
        plot.fillText(axisNumber.format(step * tick), plotLeft - 8, y, plotLeft - 12);
      }
      plot.stroke();
      plot.setLineDash([]);
      plot.textAlign = 'center';

      const barWidth = Math.max(16, Math.min(96, column * 0.5));
      periods.forEach((label, index) => {
        const value = values[index];
        const selected = index === point;
        const center = plotLeft + column * (index + 0.5);
        if (value !== undefined) {
          const barHeight = (value / ceiling) * plotHeight;
          const top = plotBottom - barHeight;
          const left = center - barWidth / 2;
          if (barHeight > 0) {
            plot.fillStyle = selected ? highlight : accent;
            plot.strokeStyle = content;
            plot.lineWidth = 2;
            if (typeof plot.roundRect === 'function') {
              plot.beginPath();
              plot.roundRect(left, top, barWidth, barHeight, [6, 6, 0, 0]);
              plot.fill();
              if (selected) plot.stroke();
            } else {
              plot.fillRect(left, top, barWidth, barHeight);
              if (selected) plot.strokeRect(left, top, barWidth, barHeight);
            }
            if (selected && barHeight >= 12) {
              plot.beginPath();
              plot.arc(center, top + 6, 3, 0, Math.PI * 2);
              plot.fillStyle = surface;
              plot.fill();
              plot.stroke();
            }
          }
          plot.font = `${selected ? 'bold ' : ''}12px ${fontFamily}`;
          plot.fillStyle = selected ? content : muted;
          plot.fillText(String(value), center, top - 9, column);
        }
        plot.font = `${selected ? 'bold 12px' : '11px'} ${fontFamily}`;
        plot.fillStyle = selected ? accent : muted;
        plot.fillText(label, center, plotBottom + 17, column);
      });
    },
  );

  /** @description 문서 테마나 컨테이너가 바뀔 때 최신 차트 상태로 다시 그리기 */
  const drawLatest = useEffectEvent(() => draw(active, labels, ui.point));

  /** @description 뷰포트 폭·픽셀 비율·테마 변경 감시와 화면 이탈 시 구독 정리 */
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    chartWidthRef.current = viewport.getBoundingClientRect().width;
    let resize: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      resize = new ResizeObserver(([entry]) => {
        const width = entry.contentRect.width;
        if (width === chartWidthRef.current) return;
        chartWidthRef.current = width;
        drawLatest();
      });
      resize.observe(viewport);
    }

    const redraw = () => drawLatest();
    const resizeWindow = () => {
      chartWidthRef.current = viewport.getBoundingClientRect().width;
      drawLatest();
    };
    const theme = matchMedia('(prefers-color-scheme: dark)');
    const themeObserver = new MutationObserver(redraw);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    theme.addEventListener('change', redraw);
    window.addEventListener('resize', resizeWindow);
    return () => {
      resize?.disconnect();
      themeObserver.disconnect();
      theme.removeEventListener('change', redraw);
      window.removeEventListener('resize', resizeWindow);
    };
  }, []);

  /** @description 계열이나 선택된 기간이 바뀔 때 그리기 */
  useEffect(() => {
    draw(active, labels, ui.point);
  }, [active, labels, ui.point]);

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
        {series.map((entry, index) => (
          <Button
            key={entry.label}
            type="button"
            size="sm"
            tone="secondary"
            aria-pressed={ui.seriesIndex === index}
            onClick={() => {
              uiObj.seriesIndex = index;
              uiObj.point = -1;
            }}
          >
            {entry.label}
          </Button>
        ))}
      </fieldset>
      <div ref={viewportRef} className="w-full min-w-0 max-w-[960px]">
        <canvas
          role="img"
          aria-label={title}
          ref={canvasRef}
          width={1}
          height={chartHeight}
          className="block h-[260px] w-full min-w-0 max-w-[960px]"
          onPointerMove={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const logicalWidth = chartWidthRef.current;
            const plotWidth = logicalWidth - horizontalInset;
            if (bounds.width === 0 || bounds.height === 0 || plotWidth <= 0) return;
            const offset = ((event.clientX - bounds.left) / bounds.width) * logicalWidth - plotLeft;
            const y = ((event.clientY - bounds.top) / bounds.height) * chartHeight;
            uiObj.point =
              labels.length > 0 &&
              active?.values.length &&
              offset >= 0 &&
              offset < plotWidth &&
              y >= plotTop &&
              y <= plotBottom
                ? Math.floor((offset * labels.length) / plotWidth)
                : -1;
          }}
          onPointerLeave={() => {
            uiObj.point = -1;
          }}
        />
      </div>
      <fieldset className="flex basis-full flex-wrap gap-2">
        <legend className="sr-only">차트 값</legend>
        {labels.map((label, index) => (
          <Button
            key={label}
            type="button"
            size="sm"
            tone="secondary"
            aria-label={`${label}: ${active?.values[index] ?? '데이터 없음'}`}
            aria-pressed={ui.point === index}
            onFocus={() => {
              uiObj.point = index;
            }}
            onBlur={() => {
              uiObj.point = -1;
            }}
            onClick={() => {
              uiObj.point = index;
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              uiObj.point = -1;
              event.stopPropagation();
            }}
          >
            {label}
          </Button>
        ))}
      </fieldset>
      <p role="status" className="min-h-5 basis-full text-sm text-muted">
        {labels[ui.point] !== undefined && active
          ? `${labels[ui.point]} · ${active.label} ${active.values[ui.point] ?? '데이터 없음'}`
          : '막대 위에 마우스를 올리거나 기간 버튼을 선택해 주세요.'}
      </p>
    </figure>
  );
}

export { EasyChart, getChartScale };
