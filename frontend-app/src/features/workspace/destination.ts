export type Destination = 'dashboard' | 'tasks' | 'settings';
export function afterLogin(target: unknown): Destination {
  return target === 'tasks' || target === 'settings' ? target : 'dashboard';
}
