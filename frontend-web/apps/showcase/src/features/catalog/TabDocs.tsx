/**
 * 파일명: src/features/catalog/TabDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 방향키로 전환하는 관련 콘텐츠 패널 예제
 */

import { Tab } from '../../components/Tab';

const tabs = [
  { id: 'summary', label: '개요', content: <p>이 작업의 목적을 간단히 정리합니다.</p> },
  { id: 'history', label: '변경 이력', content: <p>첫 검토 의견을 반영했습니다.</p> },
  { id: 'owners', label: '참여자', content: <p>기획과 디자인 팀이 함께 참여합니다.</p> },
];

/** @description 방향키로 전환하는 관련 콘텐츠 패널 예제 */
function TabDocs() {
  return <Tab label="작업 문서" items={tabs} />;
}

export { TabDocs };
