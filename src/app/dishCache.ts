import type { DishView } from '../data/types.ts';

/**
 * 点卡片时先把列表里的这道菜记下来，弹层就能立刻渲染，
 * 不必等一次网络往返（Supabase 模式下 getDish 约 300–800ms）。
 */
let remembered: DishView | null = null;

export function rememberDish(dish: DishView): void {
  remembered = dish;
}

export function recallDish(id: string): DishView | null {
  return remembered && remembered.id === id ? remembered : null;
}

export function forgetDish(id?: string): void {
  if (!id || remembered?.id === id) remembered = null;
}
