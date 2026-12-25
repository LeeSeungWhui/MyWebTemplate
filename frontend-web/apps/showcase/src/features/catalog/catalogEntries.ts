/**
 * 파일명: src/features/catalog/catalogEntries.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 카탈로그 항목의 순서와 속성·실행 예제·원문 등록
 */

import { AlertDocs } from './AlertDocs.tsx';
import alertDocsSource from './AlertDocs.tsx?raw';
import { AppFormDocs } from './AppFormDocs.tsx';
import appFormDocsSource from './AppFormDocs.tsx?raw';
import { BadgeDocs } from './BadgeDocs.tsx';
import badgeDocsSource from './BadgeDocs.tsx?raw';
import { ButtonDocs } from './ButtonDocs.tsx';
import buttonDocsSource from './ButtonDocs.tsx?raw';
import { CardDocs } from './CardDocs.tsx';
import cardDocsSource from './CardDocs.tsx?raw';
import { CheckButtonDocs } from './CheckButtonDocs.tsx';
import checkButtonDocsSource from './CheckButtonDocs.tsx?raw';
import { CheckboxDocs } from './CheckboxDocs.tsx';
import checkboxDocsSource from './CheckboxDocs.tsx?raw';
import { ComboboxDocs } from './ComboboxDocs.tsx';
import comboboxDocsSource from './ComboboxDocs.tsx?raw';
import { ConfirmDocs } from './ConfirmDocs.tsx';
import confirmDocsSource from './ConfirmDocs.tsx?raw';
import { DateTimeDocs } from './DateTimeDocs.tsx';
import dateTimeDocsSource from './DateTimeDocs.tsx?raw';
import type { CatalogEntry } from './DocSection.tsx';
import { DrawerDocs } from './DrawerDocs.tsx';
import drawerDocsSource from './DrawerDocs.tsx?raw';
import { DropdownDocs } from './DropdownDocs.tsx';
import dropdownDocsSource from './DropdownDocs.tsx?raw';
import { EasyChartDocs } from './EasyChartDocs.tsx';
import easyChartDocsSource from './EasyChartDocs.tsx?raw';
import { EasyEditorDocs } from './EasyEditorDocs.tsx';
import easyEditorDocsSource from './EasyEditorDocs.tsx?raw';
import { EmptyDocs } from './EmptyDocs.tsx';
import emptyDocsSource from './EmptyDocs.tsx?raw';
import { IconDocs } from './IconDocs.tsx';
import iconDocsSource from './IconDocs.tsx?raw';
import { InputDocs } from './InputDocs.tsx';
import inputDocsSource from './InputDocs.tsx?raw';
import { LoadingDocs } from './LoadingDocs.tsx';
import loadingDocsSource from './LoadingDocs.tsx?raw';
import { ModalDocs } from './ModalDocs.tsx';
import modalDocsSource from './ModalDocs.tsx?raw';
import { NumberInputDocs } from './NumberInputDocs.tsx';
import numberInputDocsSource from './NumberInputDocs.tsx?raw';
import { PaginationDocs } from './PaginationDocs.tsx';
import paginationDocsSource from './PaginationDocs.tsx?raw';
import { PdfViewerDocs } from './PdfViewerDocs.tsx';
import pdfViewerDocsSource from './PdfViewerDocs.tsx?raw';
import { RadioButtonDocs } from './RadioButtonDocs.tsx';
import radioButtonDocsSource from './RadioButtonDocs.tsx?raw';
import { RadioboxDocs } from './RadioboxDocs.tsx';
import radioboxDocsSource from './RadioboxDocs.tsx?raw';
import { SelectDocs } from './SelectDocs.tsx';
import selectDocsSource from './SelectDocs.tsx?raw';
import { SkeletonDocs } from './SkeletonDocs.tsx';
import skeletonDocsSource from './SkeletonDocs.tsx?raw';
import { StatDocs } from './StatDocs.tsx';
import statDocsSource from './StatDocs.tsx?raw';
import { SwitchDocs } from './SwitchDocs.tsx';
import switchDocsSource from './SwitchDocs.tsx?raw';
import { TabDocs } from './TabDocs.tsx';
import tabDocsSource from './TabDocs.tsx?raw';
import { TableDocs } from './TableDocs.tsx';
import tableDocsSource from './TableDocs.tsx?raw';
import { TextareaDocs } from './TextareaDocs.tsx';
import textareaDocsSource from './TextareaDocs.tsx?raw';
import { ToastDocs } from './ToastDocs.tsx';
import toastDocsSource from './ToastDocs.tsx?raw';
import { TooltipDocs } from './TooltipDocs.tsx';
import tooltipDocsSource from './TooltipDocs.tsx?raw';

const catalogEntryList = [
  {
    id: 'forms',
    label: '폼 (useAppForm)',
    description: '제출 폼과 안정 ID 목록을 useAppForm·useImmer로 구성하는 예제',
    props: [
      {
        name: 'useAppForm(options)',
        type: 'form',
        description: '제출 폼 상태와 Zod 검증을 소유하는 폼 팩토리',
      },
      {
        name: 'form.AppField / form.AppForm',
        type: 'JSX',
        description: '공유 어댑터로 입력과 제출 버튼을 연결',
      },
      {
        name: 'submitAppForm(form)',
        type: 'Promise<void>',
        description: '이전 제출 오류를 지우고 검사한 뒤 통과한 값만 onSubmit에 전달',
      },
    ],
    Example: AppFormDocs,
    source: appFormDocsSource,
  },
  {
    id: 'buttons',
    label: '버튼 (Button)',
    description: '기본·보조·위험 동작의 크기와 처리 중 비활성 상태 비교',
    props: [
      { name: 'type', type: "'button' | 'submit' | 'reset'", description: '브라우저 기본 폼 동작을 명시' },
      {
        name: 'tone',
        type: "'primary' | 'secondary' | 'danger' | 'link' | 'choice'",
        description: '주·보조·위험·링크·선택 액션의 표현',
      },
      { name: 'size', type: "'sm' | 'md' | 'lg' | 'segment'", description: '클릭 영역과 여백 크기' },
      { name: 'loading / disabled', type: 'boolean', description: '처리 중에는 클릭을 막고 처리 중 문구 표시' },
    ],
    Example: ButtonDocs,
    source: buttonDocsSource,
  },
  {
    id: 'icons',
    label: '아이콘 (Icon)',
    description: '기호 선택에 따라 텍스트 아이콘과 접근 가능 이름을 미리 보는 예제',
    props: [
      {
        name: 'name',
        type: '기호 이름',
        description: 'check, close, previous, next, info, warning, error, up, copy, menu 중 선택',
      },
      { name: 'label', type: 'string?', description: '지정하면 이름이 있는 이미지, 생략하면 보조기기에서 숨김' },
    ],
    Example: IconDocs,
    source: iconDocsSource,
  },
  {
    id: 'inputs',
    label: '입력 (Input)',
    description: '한 줄 제어 입력에서 문구 길이와 검증 오류를 즉시 확인하는 예제',
    props: [
      { name: 'id / label', type: 'string', description: 'label과 입력을 연결하는 식별자와 화면 이름' },
      {
        name: 'value / onValueChange',
        type: 'string / (value: string) => void',
        description: '현재 문자열과 변경 콜백',
      },
      { name: 'error', type: 'string?', description: '오류 설명과 aria-invalid 표시' },
      { name: 'maxLength / type', type: '네이티브 속성', description: '네이티브 입력의 길이와 의미 선택' },
      { name: 'adornment', type: 'ReactNode?', description: '입력 상자를 기준으로 놓는 장식이나 후보 목록' },
    ],
    Example: InputDocs,
    source: inputDocsSource,
  },
  {
    id: 'textareas',
    label: '멀티라인 입력 (Textarea)',
    description: '줄바꿈을 보존하는 여러 줄 입력과 실시간 문구 미리보기',
    props: [
      { name: 'id / label', type: 'string', description: '접근 가능한 레이블 연결' },
      { name: 'value / onValueChange', type: 'string / (value: string) => void', description: '여러 줄 텍스트 제어' },
      { name: 'rows / maxLength', type: 'number?', description: '초기 높이와 입력 제한' },
      { name: 'error', type: 'string?', description: '오류 메시지와 입력 연결' },
    ],
    Example: TextareaDocs,
    source: textareaDocsSource,
  },
  {
    id: 'selects',
    label: '선택 (Select)',
    description: '제어형 네이티브 선택과 사용할 수 없는 옵션의 예제',
    props: [
      { name: 'id / label', type: 'string', description: '폼 입력에 레이블 연결' },
      {
        name: 'options',
        type: 'readonly { value; label; disabled? }[]',
        description: '값·화면 라벨·선택 가능 여부 지정',
      },
      {
        name: 'value / onValueChange',
        type: 'string / (value: string) => void',
        description: '현재 옵션 값과 변경 콜백',
      },
      { name: 'error', type: 'string?', description: '유효하지 않은 선택 안내' },
    ],
    Example: SelectDocs,
    source: selectDocsSource,
  },
  {
    id: 'checkboxes',
    label: '체크박스 (Checkbox)',
    description: '개별 동의와 비활성 체크박스의 네이티브 상태 비교',
    props: [
      { name: 'id / label', type: 'string', description: '네이티브 체크박스와 보이는 레이블 연결' },
      {
        name: 'checked / onValueChange',
        type: 'boolean / (checked: boolean) => void',
        description: '체크 상태와 변경 콜백',
      },
      { name: 'disabled', type: 'boolean?', description: '클릭과 키보드 변경 불가' },
    ],
    Example: CheckboxDocs,
    source: checkboxDocsSource,
  },
  {
    id: 'checkbuttons',
    label: '체크버튼 (CheckButton)',
    description: '사각 표시와 aria-pressed로 상태를 전달하며 다시 누르면 해제되는 토글 예제',
    props: [
      { name: 'label', type: 'ReactNode', description: '텍스트 또는 보조기기 전용 문구를 포함한 버튼 레이블' },
      { name: 'checked / onChange', type: 'boolean / (checked: boolean) => void', description: '눌림 상태와 다음 값' },
      { name: 'disabled', type: 'boolean?', description: '토글 액션 차단' },
    ],
    Example: CheckButtonDocs,
    source: checkButtonDocsSource,
  },
  {
    id: 'radioboxes',
    label: '라디오박스 (Radiobox)',
    description: '연결된 라디오 그룹에서 키보드로 우선순위 하나를 선택하는 예제',
    props: [
      { name: 'name / label', type: 'string', description: '라디오 그룹의 공통 이름과 그룹 제목' },
      { name: 'options', type: 'readonly { value; label; disabled? }[]', description: '선택 가능한 값과 레이블' },
      { name: 'value / onChange', type: 'string / (value: string) => void', description: '선택된 한 값과 변경 콜백' },
    ],
    Example: RadioboxDocs,
    source: radioboxDocsSource,
  },
  {
    id: 'radiobuttons',
    label: '라디오버튼 (RadioButton)',
    description: '같은 이름을 가진 개별 라디오로 알림 채널 하나를 선택하는 예제',
    props: [
      { name: 'name / value', type: 'string', description: '같은 name으로 그룹화하고 value로 옵션 구분' },
      { name: 'label / checked', type: 'string / boolean', description: '레이블과 선택 상태' },
      { name: 'onChange', type: '(value: string) => void', description: '선택된 옵션 값 콜백' },
      { name: 'disabled', type: 'boolean?', description: '특정 라디오 비활성화' },
    ],
    Example: RadioButtonDocs,
    source: radioButtonDocsSource,
  },
  {
    id: 'switches',
    label: '스위치 (Switch)',
    description: '설정의 켜짐·꺼짐을 키보드와 포인터로 전환하는 예제',
    props: [
      { name: 'id / label', type: 'string', description: '설정 이름과 토글 컨트롤 연결' },
      {
        name: 'checked / onValueChange',
        type: 'boolean / (checked: boolean) => void',
        description: 'role=switch의 실제 on/off와 이벤트',
      },
      { name: 'disabled', type: 'boolean?', description: '상태는 보여 주되 변경 차단' },
    ],
    Example: SwitchDocs,
    source: switchDocsSource,
  },
  {
    id: 'number-inputs',
    label: '숫자 입력 (NumberInput)',
    description: '빈 값과 소수를 원문 문자열로 유지하는 범위 입력의 예제',
    props: [
      { name: 'id / label / value', type: 'string', description: '숫자가 아닌 제어 입력의 원문 문자열' },
      { name: 'min / max / step', type: '네이티브 속성', description: '네이티브 범위와 증감 간격' },
      {
        name: 'onValueChange',
        type: '(value: string) => void',
        description: '편집 중 빈 문자열을 포함한 입력값 수신',
      },
    ],
    Example: NumberInputDocs,
    source: numberInputDocsSource,
  },
  {
    id: 'datetime-inputs',
    label: '날짜/시간 (Date/Time)',
    description: '네이티브 날짜·시간 필드를 함께 편집하는 일정 예제',
    props: [
      { name: 'DateInput / value', type: 'YYYY-MM-DD 문자열', description: '네이티브 date 필드의 캘린더 입력' },
      { name: 'TimeInput / value', type: 'HH:mm 문자열', description: '네이티브 time 필드의 시각 입력' },
      {
        name: 'id / label / onValueChange',
        type: 'string / string / (value: string) => void',
        description: 'Input의 레이블·변경 계약 공유',
      },
      { name: 'min / max', type: 'string?', description: '입력 종류에 맞는 네이티브 범위' },
    ],
    Example: DateTimeDocs,
    source: dateTimeDocsSource,
  },
  {
    id: 'comboboxes',
    label: '콤보박스 (Combobox)',
    description: '팀 이름 검색과 한글 입력 및 키보드 옵션 선택 예제',
    props: [
      { name: 'label / name', type: 'string / string?', description: '접근 가능한 검색 이름과 폼 필드 이름' },
      { name: 'placeholder', type: 'string?', description: '입력이 비어 있을 때 보여 주는 검색 예시' },
      { name: 'options', type: 'readonly string[]', description: '입력값으로 검색할 단일 선택지 목록' },
      {
        name: 'value / onValueChange',
        type: 'string / (value: string) => void',
        description: '검색 원문과 선택된 값을 함께 제어',
      },
      { name: 'error', type: 'string?', description: '선택 오류와 검색 필드 연결' },
    ],
    Example: ComboboxDocs,
    source: comboboxDocsSource,
  },
  {
    id: 'dropdowns',
    label: '드롭다운 (Dropdown)',
    description: '메뉴 항목 선택과 Escape 이후 트리거 복귀를 확인하는 예제',
    props: [
      { name: 'label', type: 'string', description: '여는 버튼과 메뉴의 접근 가능한 이름' },
      {
        name: 'items',
        type: 'readonly { id; label; onSelect }[]',
        description: '안정 ID, 레이블, 선택 시 실행할 함수',
      },
      { name: 'align', type: "'left' | 'right'", description: '기본 left, right를 지정하면 트리거 우측에 맞춤' },
    ],
    Example: DropdownDocs,
    source: dropdownDocsSource,
  },
  {
    id: 'loading',
    label: '로딩 (Loading)',
    description: '로딩 표시의 노출과 해제를 직접 전환하는 예제',
    props: [
      { name: 'label', type: 'string?', description: 'role=status로 읽히는 로딩 문구' },
      { name: '표시 조건', type: '호출부 상태', description: '실제 요청의 대기 상태에 맞춰 조건부 렌더링' },
    ],
    Example: LoadingDocs,
    source: loadingDocsSource,
  },
  {
    id: 'alerts',
    label: '알림 (Alert)',
    description: '유형별 모달형 알림의 명시적 확인과 본문 인라인 배너 비교',
    props: [
      {
        name: 'AlertDialog / tone',
        type: "'info' | 'success' | 'warning' | 'error'",
        description: '열린 대화상자의 기호와 알림 유형',
      },
      { name: 'open / title / message', type: 'boolean / string? / string', description: '모달 표시 여부, 제목, 본문' },
      {
        name: 'onClose / onConfirm',
        type: '() => void / (() => void)?',
        description: '확인 시 닫기 뒤 선택적 콜백 실행',
      },
      { name: 'confirmLabel', type: 'string?', description: '하단 우측 확인 버튼의 문구' },
      {
        name: 'Alert / tone',
        type: "'info' | 'success' | 'warning' | 'error'",
        description: '상태 영역에 직접 렌더되는 인라인 배너',
      },
    ],
    Example: AlertDocs,
    source: alertDocsSource,
  },
  {
    id: 'confirms',
    label: '확인 (Confirm)',
    description: '취소 또는 명시적 확인으로 끝나는 안내·경고·위험 확인창의 예제',
    props: [
      {
        name: 'open / title / message',
        type: 'boolean / string / string',
        description: '열림 상태, 대화상자 이름, 확인 전 읽을 문구',
      },
      {
        name: 'tone',
        type: "'info' | 'warning' | 'danger'",
        description: '취소 기본 포커스를 유지하면서 동작의 위험도를 표시',
      },
      { name: 'cancelLabel / confirmLabel', type: 'string?', description: '우측 하단 버튼 이름 재정의' },
      {
        name: 'onClose / onConfirm',
        type: '() => void',
        description: '취소·Escape는 닫기만, 확인은 닫은 다음 콜백',
      },
    ],
    Example: ConfirmDocs,
    source: confirmDocsSource,
  },
  {
    id: 'toasts',
    label: '토스트 (Toast)',
    description: '여섯 위치에 단일 알림을 띄우고 닫는 네 가지 상태의 예제',
    props: [
      { name: 'message', type: 'string | undefined', description: '값이 없으면 감추고 값이 있으면 상태 메시지 표시' },
      { name: 'tone', type: "'info' | 'success' | 'warning' | 'error'", description: '상태 기호와 강조색' },
      {
        name: 'position',
        type: "top/bottom × left/center/right | 'inline'",
        description: '화면 기준 6방향 고정 배치 또는 본문 안 배치',
      },
      { name: 'returnFocusRef', type: 'RefObject?', description: '알림을 띄운 요소가 사라졌을 때 초점을 받을 요소' },
      { name: 'onClose', type: '() => void', description: '× 버튼이나 Escape 요청을 받는 콜백' },
    ],
    Example: ToastDocs,
    source: toastDocsSource,
  },
  {
    id: 'tooltips',
    label: '툴팁 (Tooltip)',
    description: '호버와 키보드 포커스에서 보조 설명을 표시하는 예제',
    props: [
      { name: 'label', type: 'string', description: '툴팁을 열고 포커스를 유지하는 트리거 이름' },
      { name: 'text', type: 'string', description: 'role=tooltip으로 연결되는 짧은 도움말' },
    ],
    Example: TooltipDocs,
    source: tooltipDocsSource,
  },
  {
    id: 'badges',
    label: '배지 (Badge)',
    description: '상태 선택에 따른 중립·정보·성공·경고·오류 배지의 비교',
    props: [
      { name: 'children', type: 'ReactNode', description: '색만으로 구분하지 않는 짧은 상태 문구' },
      {
        name: 'tone',
        type: "'neutral' | 'info' | 'success' | 'warning' | 'error'",
        description: '대기·안내·완료·주의·오류 상태의 강조 방식',
      },
    ],
    Example: BadgeDocs,
    source: badgeDocsSource,
  },
  {
    id: 'stats',
    label: '통계 (Stat)',
    description: '요약 기간에 따라 숫자와 보조 설명을 바꾸는 통계 예제',
    props: [
      { name: 'label', type: 'string', description: '측정 항목의 이름' },
      { name: 'value', type: 'string | number', description: '가장 먼저 읽을 현재 값' },
      { name: 'hint', type: 'string?', description: '기간, 단위, 비교 근거 등 보조 문구' },
    ],
    Example: StatDocs,
    source: statDocsSource,
  },
  {
    id: 'skeletons',
    label: '스켈레톤 (Skeleton)',
    description: '콘텐츠가 도착하기 전과 후의 자리 표시 전환 예제',
    props: [
      { name: 'size', type: "'line' | 'row' | 'summary'", description: '한 줄·목록 행·요약 상자의 높이, 기본 line' },
      { name: '레이아웃', type: '부모 너비 기준', description: '본문과 비슷한 폭으로 배치해 이동 최소화' },
      { name: '접근성', type: '로딩 상태는 별도 안내', description: '필요하면 Loading 또는 aria-busy와 조합' },
    ],
    Example: SkeletonDocs,
    source: skeletonDocsSource,
  },
  {
    id: 'empties',
    label: '빈 상태 (Empty)',
    description: '데이터가 없을 때 안내와 복구 동작을 제공하는 예제',
    props: [
      { name: 'title', type: 'string', description: '빈 상태를 나타내는 짧은 제목' },
      { name: 'description', type: 'string?', description: '원인 또는 다음에 해볼 수 있는 행동' },
      { name: 'children', type: 'ReactNode?', description: '조건 초기화나 목록으로 이동하는 실제 액션' },
    ],
    Example: EmptyDocs,
    source: emptyDocsSource,
  },
  {
    id: 'cards',
    label: '카드 (Card)',
    description: '제목과 헤더 액션을 갖춘 카드에서 세부 정보를 펼치는 예제',
    props: [
      { name: 'title', type: 'string', description: 'section의 접근 가능한 이름을 제공하는 제목' },
      { name: 'action', type: 'ReactNode?', description: '제목 옆에 둘 선택적 버튼이나 링크' },
      { name: 'children', type: 'ReactNode', description: '업무 요약이나 세부 정보 등의 본문' },
    ],
    Example: CardDocs,
    source: cardDocsSource,
  },
  {
    id: 'tables',
    label: '테이블 (EasyTable)',
    description: '열 렌더러와 외부 제어로 채운 업무 표 및 빈 상태 비교',
    props: [
      { name: 'caption', type: 'string', description: '표 목적을 말해 주는 접근 가능한 제목' },
      { name: 'columns', type: 'readonly TableColumn<Row>[]', description: '열 ID·레이블·cell(row) 렌더 함수' },
      { name: 'columns[].align', type: "'end'?", description: '수량과 같은 숫자 열은 끝쪽에 정렬' },
      { name: 'rows', type: 'readonly Row[]', description: '고유 id가 있는 표시 행' },
      { name: 'empty', type: 'string?', description: '행이 없을 때 보여 주는 기본 또는 커스텀 문구' },
    ],
    Example: TableDocs,
    source: tableDocsSource,
  },
  {
    id: 'pagination',
    label: '페이지네이션 (Pagination)',
    description: '페이지 번호로 표시 행이 달라지고 양 끝에서 이동이 제한되는 예제',
    props: [
      { name: 'page', type: 'number', description: '1부터 시작하는 현재 페이지' },
      { name: 'totalPages', type: 'number', description: '전체 페이지 수' },
      { name: 'label', type: 'string?', description: '여러 페이지 이동을 구분하는 탐색 이름 (기본: 페이지 이동)' },
      {
        name: 'onPageChange',
        type: '(page: number) => void',
        description: '유효한 다음 페이지를 받아 화면이나 URL을 갱신',
      },
    ],
    Example: PaginationDocs,
    source: paginationDocsSource,
  },
  {
    id: 'tabs',
    label: '탭 (Tab)',
    description: '방향키로 전환하는 관련 콘텐츠 패널 예제',
    props: [
      { name: 'label', type: 'string', description: '탭 목록에 제공하는 접근 가능한 이름' },
      {
        name: 'items',
        type: 'readonly { id; label; content }[]',
        description: '고유 ID·탭 레이블·선택 시 표시할 패널',
      },
      { name: '키보드', type: 'ArrowLeft / ArrowRight / Home / End', description: '선택과 초점을 함께 이동' },
    ],
    Example: TabDocs,
    source: tabDocsSource,
  },
  {
    id: 'drawers',
    label: '드로어 (Drawer)',
    description: '기본 패널과 네 방향의 슬라이드 진입·퇴장 및 접기 버튼 예제',
    props: [
      { name: 'open / onClose', type: 'boolean / () => void', description: '셸을 유지하고 외부 상태로 열고 닫음' },
      {
        name: 'side',
        type: "'right' | 'left' | 'top' | 'bottom'",
        description: '기본은 오른쪽, 지정된 가장자리에서 슬라이드',
      },
      { name: 'collapseButton', type: 'boolean?', description: '같은 방향으로 접기 위한 가장자리 보조 버튼' },
      { name: 'title / children', type: 'string / ReactNode', description: '대화상자 제목과 패널 내용' },
      { name: 'size / closeOnBackdrop', type: 'sm–xl / boolean?', description: '패널 크기와 배경 클릭 닫기 선택' },
    ],
    Example: DrawerDocs,
    source: drawerDocsSource,
  },
  {
    id: 'modals',
    label: '모달 (Modal)',
    description: '기본 모달과 세 크기 및 우상단 닫기 동작 비교',
    props: [
      { name: 'open / onClose', type: 'boolean / () => void', description: '호출부의 열림 상태와 닫기 요청 처리' },
      { name: 'title / children', type: 'string / ReactNode', description: '모달 이름과 내부 콘텐츠' },
      { name: 'size', type: "'sm' | 'md' | 'lg' | 'xl'", description: '기본 md, 화면 폭에 따라 최대 너비 변경' },
      { name: 'closeOnBackdrop', type: 'boolean?', description: '배경 클릭으로 닫을지 선택, 기본 true' },
    ],
    Example: ModalDocs,
    source: modalDocsSource,
  },
  {
    id: 'editors',
    label: '리치 에디터 (EasyEditor)',
    description: '제어 입력과 서식 미리보기·실행취소·초기화를 검사하는 예제',
    props: [
      { name: 'label / name', type: 'string / string?', description: '편집 입력의 레이블과 선택적 폼 이름' },
      { name: 'initial / value', type: 'string', description: '초기화의 기준 원문과 현재 제어값' },
      { name: 'onChange', type: '(value: string) => void', description: '서식 적용·입력·실행취소 결과의 원문 전달' },
      { name: 'error', type: 'string?', description: '접근 가능한 입력 오류 안내' },
    ],
    Example: EasyEditorDocs,
    source: easyEditorDocsSource,
  },
  {
    id: 'easychart',
    label: '차트 (EasyChart)',
    description: '기간과 계열의 값을 키보드·포인터로 탐색하는 Canvas 막대 차트 예제',
    props: [
      { name: 'title', type: 'string', description: '차트 캡션과 Canvas의 접근 가능한 이름' },
      { name: 'labels', type: 'readonly string[]', description: '막대의 기간·범주 순서' },
      { name: 'series', type: 'readonly { label; values }[]', description: '계열 이름과 labels 순서에 맞춘 숫자 값' },
    ],
    Example: EasyChartDocs,
    source: easyChartDocsSource,
  },
  {
    id: 'pdfviewer',
    label: 'PDF 뷰어 (PdfViewer)',
    description: '로컬 PDF 페이지·확대·샘플 누락과 워커 해제를 살펴보는 예제',
    props: [
      { name: 'title', type: 'string', description: 'PDF 캡션과 페이지 Canvas 접근 가능 이름' },
      { name: 'onLoadBytes', type: '(() => Uint8Array)?', description: '컴포넌트에 전달할 로컬 PDF 원문 공급 함수' },
      { name: '샘플 없음', type: 'onLoadBytes 생략', description: '원격 폴백 없이 누락 상태를 표시' },
    ],
    Example: PdfViewerDocs,
    source: pdfViewerDocsSource,
  },
] satisfies readonly CatalogEntry[];

export { catalogEntryList };
