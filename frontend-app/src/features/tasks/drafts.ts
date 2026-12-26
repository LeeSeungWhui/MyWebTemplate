import type { Attempt } from '../../lib/attempt.ts';
import type { statuses } from './taskStatus.ts';

export type Draft = {
  taskNm: string;
  taskDesc: string;
  taskSt: keyof typeof statuses;
  tagJson: string[];
  taskAmt: string;
};
export function taskDraft(item?: Draft): Draft {
  if (!item) return { taskNm: '', taskDesc: '', taskSt: 'ready', taskAmt: '0', tagJson: [] };
  const { taskNm, taskDesc, taskSt, tagJson, taskAmt } = item;
  return { taskNm, taskDesc, taskSt, tagJson, taskAmt };
}
// Send only what this edit changed, so another device's newer values survive.
// Tags are display-only here and are never part of an update. The API trims a description.
// A failed save may still have been stored, so whatever it sent is sent again even when put back.
export function taskChanges(
  saved: Draft,
  draft: Draft,
  sent: Partial<Draft> = {},
): Partial<Omit<Draft, 'tagJson'>> {
  return {
    ...('taskNm' in sent || draft.taskNm !== saved.taskNm ? { taskNm: draft.taskNm } : {}),
    ...('taskDesc' in sent || (draft.taskDesc !== saved.taskDesc && draft.taskDesc.trim() !== saved.taskDesc)
      ? { taskDesc: draft.taskDesc }
      : {}),
    ...('taskSt' in sent || draft.taskSt !== saved.taskSt ? { taskSt: draft.taskSt } : {}),
    ...('taskAmt' in sent || draft.taskAmt !== saved.taskAmt ? { taskAmt: draft.taskAmt } : {}),
  };
}

export type Selection = number | 'new' | null;
export type Open = NonNullable<Selection>;
// `saved` is the task as it was when this draft began; later reloads must not look like edits.
type LocalDraft = { saved: Draft; fields: Draft; sent?: Partial<Draft>; attempt: Attempt };
// Owned by the signed-in member above the navigation, in memory only.
export type Drafts = Map<Open, LocalDraft>;
