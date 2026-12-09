/**
 * 파일명: src/features/catalog/DataClassDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 폼 초안과 안정 ID가 있는 목록을 Valtio 스냅샷과 쓰기 참조로 분리하는 예제
 */

import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { bind } from '../../lib/easy/bind';
import { useEasyListRef } from '../../lib/easy/useEasyListRef';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 폼 초안과 안정 ID가 있는 목록을 Valtio 스냅샷과 쓰기 참조로 분리하는 예제 */
function DataClassDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ title: '', nextId: 2 }));
  const uiObj = uiRef.current;
  const [task, taskRef] = useEasyListRef(() => [{ id: 1, title: '목록에 들어 있는 첫 업무' }]);
  const taskList = taskRef.current;

  /** @description 공백을 제거한 새 업무에 안정 ID를 부여하고 입력 비우기 */
  function addTask(): void {
    const title = uiObj.title.trim();
    if (!title) return;
    taskList.push({ id: uiObj.nextId, title });
    uiObj.nextId += 1;
    uiObj.title = '';
  }

  /** @description 목록에서 선택한 안정 ID의 업무 삭제 */
  function removeTask(id: number): void {
    const index = taskList.findIndex((row) => row.id === id);
    if (index >= 0) taskList.splice(index, 1);
  }

  return (
    <div className="space-y-3">
      <Input id="doc-task-title" label="새 업무 이름" {...bind(ui, () => uiRef, 'title')} />
      <Button type="button" disabled={!ui.title.trim()} onClick={addTask}>
        목록에 추가
      </Button>
      <ul aria-label="작성한 업무" className="divide-y divide-line border-y border-line">
        {task.map(({ id, title }) => (
          <li key={id} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0 wrap-anywhere">{title}</span>
            <Button
              type="button"
              size="sm"
              tone="secondary"
              aria-label={`${title} 제거`}
              onClick={() => removeTask(id)}
            >
              제거
            </Button>
          </li>
        ))}
      </ul>
      <p role="status" className="text-sm text-muted">
        목록에 {task.length}개 업무
      </p>
    </div>
  );
}

export { DataClassDocs };
