import type { DishView } from '../data/types.ts';

interface MenuSnapshot {
  key: string;
  items: DishView[];
  next: string | null;
  at: number;
}

const TTL = 45_000;
let snapshot: MenuSnapshot | null = null;

export function saveMenu(key: string, items: DishView[], next: string | null): void {
  snapshot = { key, items, next, at: Date.now() };
}

export function readMenu(key: string): { items: DishView[]; next: string | null } | null {
  if (!snapshot || snapshot.key !== key) return null;
  if (Date.now() - snapshot.at > TTL) return null;
  return { items: snapshot.items, next: snapshot.next };
}

export function dropMenu(): void {
  snapshot = null;
}
