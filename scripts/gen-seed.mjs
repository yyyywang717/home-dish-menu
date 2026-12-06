import { writeFileSync } from 'node:fs';
import { createSeed } from '../src/data/seed.ts';

const seed = createSeed();
const esc = (value) => String(value).replace(/'/g, "''");
const catName = new Map(seed.categories.map((c) => [c.id, c.name]));
const dishName = new Map(seed.dishes.map((d) => [d.id, d.name]));

const lines = [
  '-- 初始菜单数据（第一次初始化时执行；重复执行不会重复插入）',
  'begin;',
];

for (const c of seed.categories) {
  lines.push(
    `insert into public.categories (name, sort, hidden) values ('${esc(c.name)}', ${c.sort}, ${c.hidden}) on conflict (name) do nothing;`,
  );
}

for (const d of seed.dishes) {
  lines.push(`insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '${esc(d.name)}', c.id, '${esc(d.description)}', '${esc(d.imageUrl ?? '')}', ${d.pinned}, ${d.sort}, '${d.createdAt}', '${d.updatedAt}'
from public.categories c
where c.name = '${esc(catName.get(d.categoryId))}'
  and not exists (select 1 from public.dishes x where x.name = '${esc(d.name)}');`);
}

for (const r of seed.recipes) {
  const cat = r.categoryId
    ? `(select id from public.categories where name = '${esc(catName.get(r.categoryId))}')`
    : 'null';
  const dish = r.dishId
    ? `(select id from public.dishes where name = '${esc(dishName.get(r.dishId))}' limit 1)`
    : 'null';
  lines.push(`insert into public.recipes (title, category_id, description, notes, dish_id, ingredients, steps, created_at, updated_at)
select '${esc(r.title)}', ${cat}, '${esc(r.description)}', '${esc(r.notes)}', ${dish}, '${esc(JSON.stringify(r.ingredients))}'::jsonb, '${esc(JSON.stringify(r.steps))}'::jsonb, '${r.createdAt}', '${r.updatedAt}'
where not exists (select 1 from public.recipes x where x.title = '${esc(r.title)}');`);
}

lines.push('commit;', '');
writeFileSync(new URL('../supabase/seed.sql', import.meta.url), lines.join('\n'));
console.log('wrote supabase/seed.sql');
