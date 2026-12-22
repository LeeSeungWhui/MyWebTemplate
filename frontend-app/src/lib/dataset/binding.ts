// Catalog bindings are external EasyObj proxies, not React-owned state. Avoid duplicate notifications.
export function writeBinding(target: Record<string, unknown>, key: string, value: unknown) {
  if (!Object.is(target[key], value)) target[key] = value;
}
