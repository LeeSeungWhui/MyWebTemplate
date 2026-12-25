/**
 * 파일명: tests/components.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 확장 컨트롤과 Rich 위젯의 접근 가능 마크업 및 실패 상태
 */

import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { CheckButton } from '../src/components/CheckButton.tsx';
import { Combobox } from '../src/components/Combobox.tsx';
import { getChartScale } from '../src/components/chartScale.ts';
import { RadioButton } from '../src/components/controls/RadioButton.tsx';
import { DateInput } from '../src/components/DateInput.tsx';
import { EasyChart } from '../src/components/EasyChart.tsx';
import { EasyEditor } from '../src/components/EasyEditor.tsx';
import { EasyTable } from '../src/components/EasyTable.tsx';
import { PdfViewer } from '../src/components/PdfViewer.tsx';
import { Radiobox } from '../src/components/Radiobox.tsx';
import { TimeInput } from '../src/components/TimeInput.tsx';
import { Tooltip } from '../src/components/Tooltip.tsx';
import { samplePdfBytes } from '../src/fixtures/samplePdf.ts';

const onChange = vi.fn();

test('exposes checked state, group labeling, native input semantics and tooltip relationship', () => {
  const markup = renderToStaticMarkup(
    <>
      <CheckButton label="관심" checked disabled onChange={onChange} />
      <Radiobox
        label="그룹"
        name="group"
        options={[{ label: '일반', value: 'normal' }]}
        value="normal"
        onChange={onChange}
      />
      <RadioButton label="알림" name="notify" value="on" checked onChange={onChange} />
      <DateInput id="day" label="날짜" value="2026-12-09" onValueChange={onChange} />
      <TimeInput id="when" label="시간" value="13:30" onValueChange={onChange} />
      <Combobox
        label="팀"
        placeholder="팀 이름을 입력하세요"
        value=""
        options={['기획']}
        error="선택해 주세요."
        onValueChange={onChange}
      />
      <Tooltip label="도움말" text="도움말 본문" />
    </>,
  );
  expect(markup).toMatch(/<button\b[^>]*aria-pressed="true"[^>]*><span aria-hidden="true"[^>]*><\/span>관심<\/button>/);
  expect(markup).toContain('<legend');
  expect(markup).toMatch(/type="radio"[^>]*name="group"/);
  expect(markup).toMatch(/type="radio"[^>]*name="notify"/);
  expect(markup).toMatch(/type="date"[^>]*value="2026-12-09"/);
  expect(markup).toMatch(/type="time"[^>]*value="13:30"/);
  expect(markup).toMatch(/role="combobox"[^>]*aria-expanded="false"[^>]*aria-invalid="true"/);
  expect(markup).toMatch(/<input[^>]*placeholder="팀 이름을 입력하세요"/);
  expect(markup).toContain('role="tooltip" hidden');
  expect(markup).not.toContain(' style=');
});

test('renders accessible table columns, chart values and escaped formatted editor text', () => {
  const markup = renderToStaticMarkup(
    <>
      <EasyTable caption="팀 조회" rows={[]} columns={[{ id: 'name', label: '팀명', cell: () => '기획' }]} />
      <EasyChart title="팀 추이" labels={['9월']} series={[{ label: '업무', values: [24] }]} />
      <EasyEditor
        label="메모"
        initial=""
        value={'# 제목\n- **굵게** *기울임* \u0060코드\u0060 <script>'.replaceAll('\\u0060', String.fromCharCode(96))}
        onChange={onChange}
      />
    </>,
  );
  expect(markup).toContain('scope="col"');
  expect(markup).toContain('표시할 항목이 없습니다.');
  expect(markup).toContain('aria-label="9월: 24"');
  expect(markup).toContain('<strong>굵게</strong>');
  expect(markup).toContain('<em>기울임</em>');
  expect(markup).toContain('&lt;script&gt;');
  expect(markup).not.toContain('<script>');
});

test('aligns a data column and its header to the same end edge', () => {
  const markup = renderToStaticMarkup(
    <EasyTable
      caption="팀 조회"
      rows={[{ id: 'dev', count: 16 }]}
      columns={[{ id: 'count', label: '진행', align: 'end', cell: (row) => row.count }]}
    />,
  );
  expect(markup).toMatch(/<th scope="col" class="[^"]*text-end">진행<\/th>/);
  expect(markup).toMatch(/<td class="[^"]*text-end">16<\/td>/);
});

test.each([
  [
    [24, 38, 29, 42],
    [0, 10, 20, 30, 40, 50],
  ],
  [
    [18, 22, 21, 16],
    [0, 5, 10, 15, 20, 25],
  ],
  [
    [0, 0],
    [0, 1, 2, 3, 4, 5],
  ],
])('uses five integer intervals for chart values %j', (values, expectedTicks) => {
  const scale = getChartScale(920, values.length, values);
  if (!scale) throw new Error('Expected a drawable chart');
  const { step, ceiling } = scale;
  const ticks = Array.from({ length: ceiling / step + 1 }, (_, index) => step * index);
  expect(ticks).toEqual(expectedTicks);
});

test.each<[number, number, number[]]>([
  [920, 4, []],
  [920, 0, [42]],
  [64, 4, [42]],
  [0, 4, [42]],
])('omits a chart scale if no data can be drawn (%i px, %i labels)', (width, count, values) => {
  expect(getChartScale(width, count, values)).toBeUndefined();
});

test.each(['**굵게 시작', '** 별표 두개', '**'])('preserves unclosed bold markup: %s', (value) => {
  const markup = renderToStaticMarkup(<EasyEditor label="메모" initial="" value={value} onChange={onChange} />);
  expect(markup).toContain(`<p>${value}</p>`);
  expect(markup).not.toContain('<strong>');
});

test.each(['***', '****', '*****', '```'])('preserves unmatched delimiters: %s', (value) => {
  const markup = renderToStaticMarkup(<EasyEditor label="메모" initial="" value={value} onChange={onChange} />);
  expect(markup).toContain(`<p>${value}</p>`);
});

test('links an invalid named editor to the visible field error', () => {
  const markup = renderToStaticMarkup(
    <EasyEditor
      label="신청 메모"
      name="note"
      error="신청 메모를 입력해 주세요."
      initial="메모"
      value=""
      onChange={onChange}
    />,
  );
  const field = /<textarea[^>]*name="note"[^>]*aria-invalid="true"[^>]*aria-describedby="([^"]+)"/.exec(markup);
  expect(field?.[1]).toBeDefined();
  expect(markup).toContain(`id="${field?.[1]}" role="alert"`);
  expect(markup).toContain('신청 메모를 입력해 주세요.');
});

test('distinguishes missing PDF from a pending two-page local document', () => {
  const empty = renderToStaticMarkup(<PdfViewer title="예제 없음" />);
  const pending = renderToStaticMarkup(<PdfViewer title="예제" onLoadBytes={samplePdfBytes} />);
  expect(empty).toContain('PDF 샘플이 없습니다.');
  expect(empty).not.toContain('<canvas');
  expect(pending).toMatch(/<canvas[^>]*role="img"/);
  const text = new TextDecoder().decode(samplePdfBytes());
  expect(text).toContain('/Kids [3 0 R 5 0 R] /Count 2');
  const xref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
  expect(text.slice(xref)).toMatch(/^xref/);
});
