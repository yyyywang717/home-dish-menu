-- 初始菜单数据（第一次初始化时执行；重复执行不会重复插入）
begin;
insert into public.categories (name, sort, hidden) values ('肉类', 10, false) on conflict (name) do nothing;
insert into public.categories (name, sort, hidden) values ('蔬菜', 20, false) on conflict (name) do nothing;
insert into public.categories (name, sort, hidden) values ('海鲜', 30, false) on conflict (name) do nothing;
insert into public.categories (name, sort, hidden) values ('主食', 40, false) on conflict (name) do nothing;
insert into public.categories (name, sort, hidden) values ('日料', 50, false) on conflict (name) do nothing;
insert into public.categories (name, sort, hidden) values ('法餐', 60, false) on conflict (name) do nothing;
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '红烧肉', c.id, '冰糖炒色，小火慢炖四十分钟，肥而不腻。', './food/meat.svg', true, 1, '2026-11-02T10:00:00.000Z', '2026-11-02T10:00:00.000Z'
from public.categories c
where c.name = '肉类'
  and not exists (select 1 from public.dishes x where x.name = '红烧肉');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '黑椒牛排', c.id, '厚切西冷，海盐黑椒，五分熟最香。', './food/meat.svg', false, 2, '2026-11-05T10:00:00.000Z', '2026-11-05T10:00:00.000Z'
from public.categories c
where c.name = '肉类'
  and not exists (select 1 from public.dishes x where x.name = '黑椒牛排');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '可乐鸡翅', c.id, '不用一滴水，收汁到发亮。', './food/meat.svg', false, 3, '2026-11-08T10:00:00.000Z', '2026-11-08T10:00:00.000Z'
from public.categories c
where c.name = '肉类'
  and not exists (select 1 from public.dishes x where x.name = '可乐鸡翅');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '清炒时蔬', c.id, '当天买的菜心，蒜片爆香，三十秒出锅。', './food/veg.svg', false, 4, '2026-11-09T10:00:00.000Z', '2026-11-09T10:00:00.000Z'
from public.categories c
where c.name = '蔬菜'
  and not exists (select 1 from public.dishes x where x.name = '清炒时蔬');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '蒜蓉西兰花', c.id, '焯水一分钟，蒜末热油一泼。', './food/veg.svg', false, 5, '2026-11-11T10:00:00.000Z', '2026-11-11T10:00:00.000Z'
from public.categories c
where c.name = '蔬菜'
  and not exists (select 1 from public.dishes x where x.name = '蒜蓉西兰花');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '地三鲜', c.id, '土豆茄子青椒，先炸后炒，下饭。', './food/veg.svg', false, 6, '2026-11-12T10:00:00.000Z', '2026-11-12T10:00:00.000Z'
from public.categories c
where c.name = '蔬菜'
  and not exists (select 1 from public.dishes x where x.name = '地三鲜');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '清蒸鲈鱼', c.id, '水开上锅八分钟，淋一勺热油。', './food/sea.svg', true, 7, '2026-11-14T10:00:00.000Z', '2026-11-14T10:00:00.000Z'
from public.categories c
where c.name = '海鲜'
  and not exists (select 1 from public.dishes x where x.name = '清蒸鲈鱼');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '香煎三文鱼', c.id, '皮朝下煎脆，挤半个柠檬。', './food/sea.svg', false, 8, '2026-11-16T10:00:00.000Z', '2026-11-16T10:00:00.000Z'
from public.categories c
where c.name = '海鲜'
  and not exists (select 1 from public.dishes x where x.name = '香煎三文鱼');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '白灼虾', c.id, '滚水三十秒，蘸姜丝醋。', './food/sea.svg', false, 9, '2026-11-18T10:00:00.000Z', '2026-11-18T10:00:00.000Z'
from public.categories c
where c.name = '海鲜'
  and not exists (select 1 from public.dishes x where x.name = '白灼虾');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '葱油拌面', c.id, '小葱熬到焦香，拌上细面。', './food/staple.svg', false, 10, '2026-11-19T10:00:00.000Z', '2026-11-19T10:00:00.000Z'
from public.categories c
where c.name = '主食'
  and not exists (select 1 from public.dishes x where x.name = '葱油拌面');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '蛋炒饭', c.id, '隔夜饭，大火快炒，粒粒分明。', './food/staple.svg', false, 11, '2026-11-21T10:00:00.000Z', '2026-11-21T10:00:00.000Z'
from public.categories c
where c.name = '主食'
  and not exists (select 1 from public.dishes x where x.name = '蛋炒饭');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '牛肉丸汤', c.id, '手打丸子，清汤撒芹菜末。', './food/staple.svg', false, 12, '2026-11-22T10:00:00.000Z', '2026-11-22T10:00:00.000Z'
from public.categories c
where c.name = '主食'
  and not exists (select 1 from public.dishes x where x.name = '牛肉丸汤');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '寿喜锅', c.id, '酱油味淋清酒一比一比一，涮牛肉。', './food/jp.svg', false, 13, '2026-11-24T10:00:00.000Z', '2026-11-24T10:00:00.000Z'
from public.categories c
where c.name = '日料'
  and not exists (select 1 from public.dishes x where x.name = '寿喜锅');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '三文鱼刺身', c.id, '厚切，配山葵与酱油。', './food/jp.svg', false, 14, '2026-11-25T10:00:00.000Z', '2026-11-25T10:00:00.000Z'
from public.categories c
where c.name = '日料'
  and not exists (select 1 from public.dishes x where x.name = '三文鱼刺身');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '亲子丼', c.id, '鸡腿肉滑蛋盖饭，半熟最好。', './food/jp.svg', false, 15, '2026-11-26T10:00:00.000Z', '2026-11-26T10:00:00.000Z'
from public.categories c
where c.name = '日料'
  and not exists (select 1 from public.dishes x where x.name = '亲子丼');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '红酒炖牛肉', c.id, '红酒、胡萝卜、百里香，炖两小时。', './food/fr.svg', false, 16, '2026-11-27T10:00:00.000Z', '2026-11-27T10:00:00.000Z'
from public.categories c
where c.name = '法餐'
  and not exists (select 1 from public.dishes x where x.name = '红酒炖牛肉');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '法式洋葱汤', c.id, '洋葱炒到焦糖色，盖一片芝士面包。', './food/fr.svg', false, 17, '2026-11-28T10:00:00.000Z', '2026-11-28T10:00:00.000Z'
from public.categories c
where c.name = '法餐'
  and not exists (select 1 from public.dishes x where x.name = '法式洋葱汤');
insert into public.dishes (name, category_id, description, image_url, pinned, sort, created_at, updated_at)
select '香煎鸭胸', c.id, '皮面划十字，煎出油再进烤箱。', './food/fr.svg', false, 18, '2026-11-29T10:00:00.000Z', '2026-11-29T10:00:00.000Z'
from public.categories c
where c.name = '法餐'
  and not exists (select 1 from public.dishes x where x.name = '香煎鸭胸');
insert into public.recipes (title, category_id, description, notes, dish_id, ingredients, steps, created_at, updated_at)
select '清蒸鲈鱼', (select id from public.categories where name = '海鲜'), '家里最稳的一道菜，八分钟一条鱼。', '鱼一定要新鲜，眼睛清亮的才买。', (select id from public.dishes where name = '清蒸鲈鱼' limit 1), '[{"name":"鲈鱼","amount":"1 条（约 500g）"},{"name":"姜","amount":"5 片"},{"name":"小葱","amount":"3 根"},{"name":"蒸鱼豉油","amount":"2 勺"}]'::jsonb, '["鱼洗净擦干，两面各划两刀，鱼身下垫两根筷子让蒸汽通过。","盘底铺姜片和葱段，水开后上锅，大火蒸八分钟。","倒掉盘里的腥水，铺上新鲜葱丝，淋两勺蒸鱼豉油。","热锅烧一勺油到冒烟，浇在葱丝上，听到响声即可。"]'::jsonb, '2026-11-14T10:00:00.000Z', '2026-11-14T10:00:00.000Z'
where not exists (select 1 from public.recipes x where x.title = '清蒸鲈鱼');
insert into public.recipes (title, category_id, description, notes, dish_id, ingredients, steps, created_at, updated_at)
select '蒜蓉西兰花', (select id from public.categories where name = '蔬菜'), '十分钟能上桌的青菜。', '焯水加一点盐，颜色更绿。', (select id from public.dishes where name = '蒜蓉西兰花' limit 1), '[{"name":"西兰花","amount":"1 颗"},{"name":"大蒜","amount":"5 瓣"},{"name":"盐","amount":"适量"}]'::jsonb, '["西兰花掰小朵，淡盐水泡五分钟，冲洗干净。","水开加半勺盐，西兰花焯一分钟捞出沥干。","蒜末冷油下锅，小火炒到微黄，倒入西兰花大火翻三十秒。"]'::jsonb, '2026-11-11T10:00:00.000Z', '2026-11-11T10:00:00.000Z'
where not exists (select 1 from public.recipes x where x.title = '蒜蓉西兰花');
insert into public.recipes (title, category_id, description, notes, dish_id, ingredients, steps, created_at, updated_at)
select '番茄炒蛋', (select id from public.categories where name = '主食'), '还没上架的一道菜，先记着做法。', '', null, '[{"name":"番茄","amount":"2 个"},{"name":"鸡蛋","amount":"3 个"},{"name":"白糖","amount":"1 小勺"}]'::jsonb, '["鸡蛋加一点盐打散，热油炒到刚凝固就盛出。","番茄切块下锅，炒出沙，加糖和一点水。","倒回鸡蛋，翻匀收汁，撒葱花。"]'::jsonb, '2026-11-30T10:00:00.000Z', '2026-11-30T10:00:00.000Z'
where not exists (select 1 from public.recipes x where x.title = '番茄炒蛋');
commit;
