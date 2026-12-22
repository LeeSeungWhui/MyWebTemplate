import { useRef } from 'react';

type Props = {
  mode: 'date' | 'time';
  value: Date;
  minimumDate?: Date;
  maximumDate?: Date;
  onDismiss: () => void;
  onValueChange: (event: unknown, date: Date) => void;
};

function localDate(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export default function NativePicker({
  mode,
  value,
  minimumDate,
  maximumDate,
  onValueChange,
  onDismiss,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <input
        ref={input}
        type={mode}
        aria-label={mode === 'date' ? '날짜' : '시각'}
        defaultValue={mode === 'date' ? localDate(value) : value.toTimeString().slice(0, 5)}
        min={minimumDate && localDate(minimumDate)}
        max={maximumDate && localDate(maximumDate)}
        required
      />
      <button
        type="button"
        onClick={(event) => {
          const field = input.current;
          if (!field?.reportValidity()) return;
          onValueChange(
            event,
            new Date(mode === 'date' ? `${field.value}T00:00` : `${localDate(value)}T${field.value}`),
          );
        }}
      >
        선택
      </button>
      <button type="button" onClick={onDismiss}>
        취소
      </button>
    </div>
  );
}
