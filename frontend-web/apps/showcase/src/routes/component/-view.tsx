/**
 * 파일명: src/routes/component/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 컴포넌트 카탈로그 Showcase 화면
 */

import { Button } from '../../components/Button';
import { CheckButton } from '../../components/CheckButton';
import { Combobox } from '../../components/Combobox';
import { Confirm } from '../../components/Confirm';
import { DateInput } from '../../components/DateInput';
import { DemoPage } from '../../components/DemoPage';
import { Drawer } from '../../components/Drawer';
import { Dropdown } from '../../components/Dropdown';
import { EasyChart } from '../../components/EasyChart';
import { EasyEditor } from '../../components/EasyEditor';
import { EasyTable, type TableColumn } from '../../components/EasyTable';
import { Modal } from '../../components/Modal';
import { PdfViewer } from '../../components/PdfViewer';
import { RadioButton } from '../../components/RadioButton';
import { Radiobox } from '../../components/Radiobox';
import { TimeInput } from '../../components/TimeInput';
import { Toast } from '../../components/Toast';
import { Tooltip } from '../../components/Tooltip';
import {
  channelOptions,
  chartSeries,
  editorSeed,
  months,
  priorityOptions,
  teamSummary,
} from '../../fixtures/overview';
import { samplePdfBytes } from '../../fixtures/samplePdf';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const tableColumns: TableColumn<(typeof teamSummary)[number]>[] = [
  { id: 'team', label: '팀', cell: (row) => row.team },
  { id: 'done', label: '완료', cell: (row) => row.completed },
];

/** @description 컴포넌트 카탈로그 정적 데모 및 상호작용 화면 */
function CatalogView() {
  /* 3. UI·폼 ==== */
  const [ui, uiRef] = useEasyObjRef(() => ({
    checked: false,
    priority: 'normal',
    radio: 'email',
    date: '',
    time: '',
    team: '',
    activeOverlay: '',
    toast: '',
    note: editorSeed,
    missingPdf: false,
    emptyTable: false,
  }));
  const uiObj = uiRef.current;

  /* 5. 함수 ==== */
  /** @description 표시 중인 오버레이 해제 */
  function closeOverlay(): void {
    uiObj.activeOverlay = '';
  }

  /* 7. 렌더링 ==== */
  return (
    <DemoPage
      label="UI 라이브러리"
      title="컴포넌트 카탈로그"
      description="제어 입력, 툴팁과 대화상자, 데이터 시각화의 키보드 및 포인터 동작을 살펴보세요."
    >
      <section aria-labelledby="controls" className="space-y-4">
        <h2 id="controls" className="text-heading font-semibold">
          확장 컨트롤
        </h2>
        <div className="grid gap-4 tablet:grid-cols-3">
          <div>
            <CheckButton
              label="관심 등록"
              checked={ui.checked}
              onChange={(value) => {
                uiObj.checked = value;
              }}
            />
          </div>
          <Radiobox
            name="catalog-priority"
            label="우선순위 선택"
            value={ui.priority}
            options={priorityOptions}
            onChange={(value) => {
              uiObj.priority = value;
            }}
          />
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 text-sm">알림 방법</legend>
            <RadioButton
              name="catalog-radio"
              label="이메일 알림"
              value="email"
              checked={ui.radio === 'email'}
              onChange={(value) => {
                uiObj.radio = value;
              }}
            />
            <RadioButton
              name="catalog-radio"
              label="화면 알림"
              value="screen"
              checked={ui.radio === 'screen'}
              onChange={(value) => {
                uiObj.radio = value;
              }}
            />
          </fieldset>
          <DateInput
            id="catalog-date"
            label="예제 날짜"
            value={ui.date}
            onValueChange={(value) => {
              uiObj.date = value;
            }}
          />
          <TimeInput
            id="catalog-time"
            label="예제 시간"
            value={ui.time}
            onValueChange={(value) => {
              uiObj.time = value;
            }}
          />
          <Combobox
            label="예제 팀 검색"
            value={ui.team}
            options={channelOptions}
            onValueChange={(value) => {
              uiObj.team = value;
            }}
          />
        </div>
        <CheckButton
          label="빈 표 보기"
          checked={ui.emptyTable}
          onChange={(value) => {
            uiObj.emptyTable = value;
          }}
        />
        <EasyTable
          caption="카탈로그 예제 표"
          columns={tableColumns}
          rows={ui.emptyTable ? [] : teamSummary}
        />
      </section>
      <section aria-labelledby="overlays" className="space-y-4 border-t border-line pt-6">
        <h2 id="overlays" className="text-heading font-semibold">
          오버레이 갤러리
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            tone="secondary"
            onClick={() => {
              uiObj.activeOverlay = 'modal';
            }}
          >
            모달 열기
          </Button>
          <Button
            type="button"
            tone="secondary"
            onClick={() => {
              uiObj.activeOverlay = 'confirm';
            }}
          >
            확인창 열기
          </Button>
          <Button
            type="button"
            tone="secondary"
            onClick={() => {
              uiObj.activeOverlay = 'drawer';
            }}
          >
            드로어 열기
          </Button>
          <Dropdown
            label="메뉴 열기"
            items={[
              {
                id: 'one',
                label: '첫 번째 항목',
                onSelect: () => {
                  uiObj.toast = '첫 번째 항목을 선택했습니다.';
                },
              },
              {
                id: 'two',
                label: '두 번째 항목',
                onSelect: () => {
                  uiObj.toast = '두 번째 항목을 선택했습니다.';
                },
              },
            ]}
          />
          <Tooltip label="툴팁 도움말" text="포커스는 이 버튼에 유지됩니다." />
          <Button
            type="button"
            tone="secondary"
            onClick={() => {
              uiObj.toast = '데모 알림을 표시했습니다.';
            }}
          >
            토스트 열기
          </Button>
        </div>
        <Modal open={ui.activeOverlay === 'modal'} title="예제 모달" onClose={closeOverlay}>
          <p>Escape로 닫을 수 있습니다.</p>
        </Modal>
        <Confirm
          open={ui.activeOverlay === 'confirm'}
          title="예제 확인창"
          message="확인하면 예제 알림을 표시합니다."
          onClose={closeOverlay}
          onConfirm={() => {
            uiObj.toast = '확인했습니다.';
          }}
        />
        <Drawer open={ui.activeOverlay === 'drawer'} title="예제 드로어" onClose={closeOverlay}>
          <p>보조 내용을 보여 주는 측면 패널입니다.</p>
        </Drawer>
        <Toast
          message={ui.toast || undefined}
          onClose={() => {
            uiObj.toast = '';
          }}
        />
      </section>
      <section aria-labelledby="rich" className="space-y-4 border-t border-line pt-6">
        <h2 id="rich" className="text-heading font-semibold">
          Rich 모듈
        </h2>
        <EasyChart title="카탈로그 차트" labels={months} series={chartSeries} />
        <EasyEditor
          label="카탈로그 편집기"
          initial={editorSeed}
          value={ui.note}
          onChange={(value) => {
            uiObj.note = value;
          }}
        />
        <CheckButton
          label="누락된 PDF 보기"
          checked={ui.missingPdf}
          onChange={(value) => {
            uiObj.missingPdf = value;
          }}
        />
        <PdfViewer
          key={ui.missingPdf ? 'missing' : 'sample'}
          title="카탈로그 PDF"
          loadBytes={ui.missingPdf ? undefined : samplePdfBytes}
        />
      </section>
    </DemoPage>
  );
}

export { CatalogView };
