export type Mode = 'auto' | 'light' | 'dark';
export function themeMode(value: unknown): Mode {
  return value === 'dark' || value === 'light' ? value : 'auto';
}
