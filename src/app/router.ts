import { useMemo, useSyncExternalStore } from 'react';

export type Route =
  | { name: 'menu' }
  | { name: 'dish'; id: string }
  | { name: 'wishes' }
  | { name: 'favorites' }
  | { name: 'me' }
  | { name: 'admin-login' }
  | { name: 'admin-home' }
  | { name: 'admin-dishes' }
  | { name: 'admin-dish'; id: string | null }
  | { name: 'admin-categories' }
  | { name: 'admin-recipes' }
  | { name: 'admin-shopping' }
  | { name: 'admin-recipe'; id: string | null }
  | { name: 'admin-recipe-detail'; id: string | null }
  | { name: 'admin-support' }
  | { name: 'support' }
  | { name: 'recipe-book' }
  | { name: 'recipe-book-detail'; id: string }
  | { name: 'notfound' };

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', emit);
  window.addEventListener('popstate', emit);
  window.addEventListener('app:navigate', emit);
}

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return { name: 'menu' };

  const [head, second, third, fourth] = segments;
  if (head === 'dishes') return second ? { name: 'dish', id: second } : { name: 'menu' };
  if (head === 'wishes') return { name: 'wishes' };
  if (head === 'recipes') return second ? { name: 'recipe-book-detail', id: second } : { name: 'recipe-book' };
  if (head === 'favorites') return { name: 'favorites' };
  if (head === 'me') return { name: 'me' };
  if (head === 'support') return { name: 'support' };
  if (head === 'admin') {
    if (!second) return { name: 'admin-home' };
    if (second === 'login') return { name: 'admin-login' };
    if (second === 'dishes') {
      if (!third) return { name: 'admin-dishes' };
      return { name: 'admin-dish', id: third === 'new' ? null : third };
    }
    if (second === 'categories') return { name: 'admin-categories' };
    if (second === 'shopping') return { name: 'admin-shopping' };
    if (second === 'support') return { name: 'admin-support' };
    if (second === 'recipes') {
      if (!third) return { name: 'admin-recipes' };
      if (third === 'new') return { name: 'admin-recipe', id: null };
      if (fourth === 'edit') return { name: 'admin-recipe', id: third };
      return { name: 'admin-recipe-detail', id: third };
    }
  }
  return { name: 'notfound' };
}

export function navigate(to: string, options: { replace?: boolean } = {}): void {
  const target = `#${to.startsWith('/') ? to : `/${to}`}`;
  if (options.replace) {
    window.history.replaceState(null, '', target);
    window.dispatchEvent(new Event('app:navigate'));
  } else {
    // 不用 location.hash：改 hash 会让浏览器按锚点做一次「滚动到片段」，
    // 页面在滚动到一半时点卡片会突然跳一下。pushState 不会触发这个行为。
    window.history.pushState(null, '', target);
    window.dispatchEvent(new Event('app:navigate'));
  }
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (callback) => {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    () => (typeof window === 'undefined' ? '#/' : window.location.hash),
    () => '#/',
  );
  return useMemo(() => parseRoute(hash), [hash]);
}

export function isAdminRoute(route: Route): boolean {
  return route.name.startsWith('admin');
}
