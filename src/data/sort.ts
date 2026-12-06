import type { Dish } from './types.ts';

/** 置顶 → 排序值（小在前）→ 最近更新 → id，保证顺序全序稳定。 */
export function compareDishes(a: Dish, b: Dish): number {
  if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
  if (a.sort !== b.sort) return a.sort - b.sort;
  if (a.updatedAt !== b.updatedAt) return a.updatedAt < b.updatedAt ? 1 : -1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function sortDishes<T extends Dish>(list: readonly T[]): T[] {
  return [...list].sort(compareDishes);
}

/** keyset 分页：cursor 是上一页最后一条的 id。 */
export function paginate<T extends { id: string }>(
  sorted: readonly T[],
  limit: number,
  cursor?: string | null,
): { items: T[]; next: string | null } {
  let start = 0;
  if (cursor) {
    const index = sorted.findIndex((item) => item.id === cursor);
    if (index >= 0) start = index + 1;
  }
  const items = sorted.slice(start, start + limit);
  const hasMore = start + limit < sorted.length;
  return { items, next: hasMore && items.length > 0 ? items[items.length - 1].id : null };
}
