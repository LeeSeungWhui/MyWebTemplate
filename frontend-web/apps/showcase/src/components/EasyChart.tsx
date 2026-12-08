/**
 * 파일명: src/components/EasyChart.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Canvas2D 데모 차트와 마우스·키보드 데이터 탐색
 */

import { useEffect, useRef } from 'react';
import { useEasyObjRef } from '../lib/easy/useEasyObjRef';
import { Button } from './Button';

type ChartSeries = { label: string; values: readonly number[] };
type EasyChartProps = { title: string; labels: readonly string[]; series: readonly ChartSeries[] };
const chartWidth = 640;
const chartHeight = 240;
const inset = 32;
const plotWidth = chartWidth - inset * 2;
const plotHeight = chartHeight - inset * 2;

/** @description 포인터와 키보드로 각 값과 계열을 탐색하는 Canvas 차트 */
function EasyChart({ title, labels, series }: EasyChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ui, uiRef] = useEasyObjRef(() => ({ seriesIndex: 0, point: -1 }));
  const uiObj = uiRef.current;
  const active = series[ui.seriesIndex];

  /** @description 데이터·문서 테마·운영체제 테마에 맞춘 Canvas 다시 그리기 */
  useEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (!context || !active || !labels.length) return;
    const plot = context;
    const largest = Math.max(1, ...active.values);
    const column = plotWidth / labels.length;
    /** @description CSS semantic token으로 데이터 막대와 축 표시 */
    function draw(): void {
      const palette = getComputedStyle(document.documentElement);
      plot.clearRect(0, 0, chartWidth, chartHeight);
      plot.fillStyle = palette.getPropertyValue('--line');
      for (let row = 0; row <= 4; row += 1)
        plot.fillRect(inset, inset + (row * plotHeight) / 4, plotWidth, 1);
      active?.values.forEach((value, index) => {
        const height = (value / largest) * plotHeight;
        plot.fillStyle = palette.getPropertyValue(index === ui.point ? '--content' : '--accent');
        plot.fillRect(
          inset + column * (index + 0.2),
          chartHeight - inset - height,
          column * 0.6,
          height,
        );
      });
    }
    draw();
    const theme = matchMedia('(prefers-color-scheme: dark)');
    const observer = new MutationObserver(draw);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    theme.addEventListener('change', draw);
    return () => {
      observer.disconnect();
      theme.removeEventListener('change', draw);
    };
  }, [active, labels, ui.point]);

  return (
    <figure className="space-y-3 rounded-md border border-line bg-surface p-4">
      <figcaption className="font-semibold">{title}</figcaption>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">차트 계열</legend>
        {series.map((entry, index) => (
          <Button
            key={entry.label}
            type="button"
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
      <canvas
        role="img"
        aria-label={title}
        ref={canvasRef}
        width={chartWidth}
        height={chartHeight}
        className="block h-auto w-full max-w-[640px]"
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const offset = ((event.clientX - bounds.left) / bounds.width) * chartWidth - inset;
          uiObj.point =
            offset >= 0 && offset < plotWidth
              ? Math.floor((offset * labels.length) / plotWidth)
              : -1;
        }}
        onPointerLeave={() => {
          uiObj.point = -1;
        }}
      />
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">차트 값</legend>
        {labels.map((label, index) => (
          <Button
            key={label}
            type="button"
            tone="secondary"
            aria-label={`${label}: ${active?.values[index] ?? '데이터 없음'}`}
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
      <p role="status" className="min-h-5 text-sm text-muted">
        {ui.point >= 0
          ? `${labels[ui.point]} · ${active?.label} ${active?.values[ui.point]}`
          : '막대 위에 마우스를 올리거나 기간 버튼을 선택해 주세요.'}
      </p>
    </figure>
  );
}

export { EasyChart };
