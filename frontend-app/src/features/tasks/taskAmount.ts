// Amounts stay decimal strings end to end. A stored one may be longer than an input may be.
export function isAmount(value: unknown): value is string {
  return typeof value === 'string' && /^(?!-0$)-?(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/.test(value);
}
export function formatAmount(amount: string) {
  const [integral = ''] = amount.split('.');
  const sign = amount.startsWith('-') ? 1 : 0;
  const head = sign + ((integral.length - sign) % 3 || 3);
  return (
    integral.slice(0, head) + integral.slice(head).replace(/\d{3}/g, ',$&') + amount.slice(integral.length)
  );
}
