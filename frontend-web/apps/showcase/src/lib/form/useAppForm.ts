/**
 * 파일명: src/lib/form/useAppForm.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 공용 폼 팩토리에 Showcase 전용 여섯 어댑터를 등록한 확장 팩토리
 */

import { extendForm } from '@myweb/ui/form';
import { FormCheckButton } from './FormCheckButton';
import { FormCombobox } from './FormCombobox';
import { FormDateInput } from './FormDateInput';
import { FormEasyEditor } from './FormEasyEditor';
import { FormRadiobox } from './FormRadiobox';
import { FormTimeInput } from './FormTimeInput';

const formExtension = extendForm({
  fieldComponents: {
    CheckButton: FormCheckButton,
    Combobox: FormCombobox,
    DateInput: FormDateInput,
    EasyEditor: FormEasyEditor,
    Radiobox: FormRadiobox,
    TimeInput: FormTimeInput,
  },
});
const useAppForm = formExtension.useAppForm;

export { useAppForm };
