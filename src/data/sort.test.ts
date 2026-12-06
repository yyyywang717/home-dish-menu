import assert from 'node:assert/strict';
import test from 'node:test';
import { compareDishes, paginate, sortDishes } from './sort.ts';
import type { Dish } from './types.ts';

const dish = (over: Partial<Dish> & { id: string }): Dish => ({
  name: over.id,
  categoryId: 'cat-meat',
  description: '',
  pinned: false,
  sort: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

test('置顶永远排在前面，即使排序值更大', () => {
  const list = [dish({ id: 'b', sort: 1 }), dish({ id: 'a', sort: 99, pinned: true })];
  assert.deepEqual(
    sortDishes(list).map((d) => d.id),
    ['a', 'b'],
  );
});

test('排序值相同按最近更新，再按 id 兜底，保证全序', () => {
  const list = [
    dish({ id: 'b', sort: 5, updatedAt: '2026-01-01T00:00:00.000Z' }),
    dish({ id: 'a', sort: 5, updatedAt: '2026-02-01T00:00:00.000Z' }),
    dish({ id: 'c', sort: 5, updatedAt: '2026-01-01T00:00:00.000Z' }),
  ];
  assert.deepEqual(
    sortDishes(list).map((d) => d.id),
    ['a', 'b', 'c'],
  );
  assert.equal(compareDishes(list[0], list[0]), 0);
});

test('120 条数据按 24 条翻页不重不漏', () => {
  const all = Array.from({ length: 120 }, (_, i) => dish({ id: `d${String(i).padStart(3, '0')}`, sort: i }));
  const sorted = sortDishes(all);
  const seen: string[] = [];
  let cursor: string | null = null;
  let pages = 0;
  do {
    const page: { items: Dish[]; next: string | null } = paginate(sorted, 24, cursor);
    seen.push(...page.items.map((item) => item.id));
    cursor = page.next;
    pages += 1;
  } while (cursor && pages < 20);
  assert.equal(pages, 5);
  assert.equal(seen.length, 120);
  assert.equal(new Set(seen).size, 120);
});

test('最后一页返回 next=null', () => {
  const sorted = sortDishes([dish({ id: 'a' }), dish({ id: 'b' })]);
  assert.equal(paginate(sorted, 24).next, null);
  assert.equal(paginate(sorted, 1).next, 'a');
});

test('游标找不到时从头开始，不会静默丢数据', () => {
  const sorted = sortDishes([dish({ id: 'a' }), dish({ id: 'b' })]);
  assert.deepEqual(
    paginate(sorted, 24, 'ghost').items.map((d) => d.id),
    ['a', 'b'],
  );
});
