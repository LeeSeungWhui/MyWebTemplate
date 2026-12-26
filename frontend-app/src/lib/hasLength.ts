// Count characters like the API does: one emoji is one character, not two UTF-16 units.
export function hasLength(min: number, max: number) {
  return (value: string) => {
    const { length } = Array.from(value);
    return length >= min && length <= max;
  };
}
