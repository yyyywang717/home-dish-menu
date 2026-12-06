export function devFault(kind: 'error' | 'empty' | 'nosession'): boolean {
  if (!import.meta.env.DEV) return false;
  return new URLSearchParams(window.location.search).get('debug') === kind;
}
