import { badResponse, Failure } from '../lib/failure.ts';

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
export function success(payload: unknown) {
  if (
    !isObject(payload) ||
    payload.status !== true ||
    typeof payload.message !== 'string' ||
    (payload.requestId != null && typeof payload.requestId !== 'string') ||
    !isObject(payload.result)
  )
    throw new Failure(badResponse);
  return { result: payload.result };
}
