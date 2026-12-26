// The API returns UTC; a task registered after midnight belongs to the device's day.
export function taskDate(insertDt: string) {
  const date = new Date(insertDt);
  const two = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
