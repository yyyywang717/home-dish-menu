-- 点菜小程序：数据库结构（Supabase / Postgres）
-- 在 Supabase 控制台的 SQL Editor 里按顺序执行 schema.sql → policies.sql。
-- 约定：没有价格字段；日期默认按 Asia/Shanghai 计算。

create extension if not exists pg_trgm;

-- ---------- 基础表 ----------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null default '访客',
  avatar_url text,
  role text not null default 'guest' check (role in ('admin', 'guest')),
  created_at timestamptz not null default now()
);

create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(btrim(text)) between 1 and 60),
  done boolean not null default false,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  done_at timestamptz
);

create table if not exists public.support_settings (
  id boolean primary key default true check (id),
  wechat_qr text,
  alipay_qr text,
  note text check (note is null or char_length(note) <= 40),
  updated_at timestamptz not null default now()
);

insert into public.support_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) between 1 and 20),
  sort integer not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.dishes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 40),
  category_id uuid not null references public.categories (id) on delete restrict,
  description text not null default '',
  image_url text,
  pinned boolean not null default false,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ratings (
  dish_id uuid not null references public.dishes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  score smallint not null check (score between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (dish_id, user_id)
);

create table if not exists public.favorites (
  dish_id uuid not null references public.dishes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (dish_id, user_id)
);

create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nickname text not null default '家里人',
  dish_id uuid references public.dishes (id) on delete cascade,
  free_text text,
  wish_date date not null default ((now() at time zone 'Asia/Shanghai')::date),
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now(),
  constraint wishes_content check (
    dish_id is not null
    or length(btrim(coalesce(free_text, ''))) between 1 and 80
  )
);

create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 40),
  category_id uuid references public.categories (id) on delete set null,
  description text not null default '',
  notes text not null default '',
  dish_id uuid references public.dishes (id) on delete set null,
  ingredients jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recipes_ingredients_array check (jsonb_typeof(ingredients) = 'array'),
  constraint recipes_steps_array check (
    jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) >= 1
  )
);

-- ---------- 索引 ----------

create index if not exists dishes_category_idx on public.dishes (category_id);
create index if not exists dishes_order_idx on public.dishes (pinned desc, sort asc, updated_at desc);
create index if not exists ratings_user_idx on public.ratings (user_id);
create index if not exists favorites_user_idx on public.favorites (user_id);
create index if not exists wishes_status_idx on public.wishes (status, created_at desc);
create index if not exists wishes_dish_idx on public.wishes (dish_id);

-- 同一访客对同一道菜，同一天只许一次「点菜」
create unique index if not exists wishes_dedupe_idx
  on public.wishes (user_id, dish_id, wish_date)
  where dish_id is not null;

-- 一道菜最多挂一份菜谱
create unique index if not exists recipes_dish_idx
  on public.recipes (dish_id)
  where dish_id is not null;

-- 中文搜索：菜名、描述、分类名
create index if not exists dishes_name_trgm_idx on public.dishes using gin (name gin_trgm_ops);
create index if not exists dishes_desc_trgm_idx on public.dishes using gin (description gin_trgm_ops);
create index if not exists recipes_title_trgm_idx on public.recipes using gin (title gin_trgm_ops);

-- ---------- updated_at ----------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists dishes_touch on public.dishes;
create trigger dishes_touch before update on public.dishes
  for each row execute function public.touch_updated_at();

drop trigger if exists recipes_touch on public.recipes;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();

-- ---------- 新用户自动建档 ----------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nickname'), ''), '家人' || substr(new.id::text, 1, 4)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- 管理员判定 ----------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- ---------- 访客可见的菜品统计视图 ----------

create or replace view public.dish_stats
with (security_invoker = true) as
select
  d.id,
  round(avg(r.score)::numeric, 1) as avg_score,
  count(r.score)::int as rating_count,
  (select count(*)::int from public.wishes w where w.dish_id = d.id) as wish_count,
  (select max(w.created_at) from public.wishes w where w.dish_id = d.id) as last_wished_at
from public.dishes d
left join public.ratings r on r.dish_id = d.id
group by d.id;

-- ---------- 评论 ----------
-- 谁都能读、谁都能写（匿名访客也算登录），单条 1–120 字，不限条数；只能删自己的，管理员可删任意。

create table if not exists public.dish_comments (
  id uuid primary key default gen_random_uuid(),
  dish_id uuid not null references public.dishes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null default '家里人',
  body text not null check (char_length(btrim(body)) between 1 and 120),
  created_at timestamptz not null default now()
);

create index if not exists dish_comments_dish_idx
  on public.dish_comments (dish_id, created_at desc);

-- ---------- 照片存储桶 ----------

insert into storage.buckets (id, name, public)
values ('dish-images', 'dish-images', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('recipe-images', 'recipe-images', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('support-images', 'support-images', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;
-- 表级权限：RLS 之外还需要 GRANT，否则 authenticated 会收到 permission denied
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

alter default privileges in schema public grant select on tables to anon, authenticated;
alter default privileges in schema public grant insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to anon, authenticated;
-- 点菜小程序：行级权限（RLS）
-- 前提：schema.sql 已执行；访客通过 Supabase 匿名登录拿到 authenticated 角色。
-- 目标：访客只能读菜单、写自己的收藏/评分/愿望；管理员才能改菜单、分类和菜谱。

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.dishes enable row level security;
alter table public.ratings enable row level security;
alter table public.favorites enable row level security;
alter table public.wishes enable row level security;
alter table public.recipes enable row level security;

-- ---------- profiles ----------

drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

-- 昵称可以自己改，role 不允许通过接口改（否则访客能把自己升级成管理员）
revoke update (role) on public.profiles from authenticated;

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------- categories ----------

drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories
  for select to authenticated using (true);

drop policy if exists categories_admin_write on public.categories;
create policy categories_admin_write on public.categories
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- dishes ----------

drop policy if exists dishes_read on public.dishes;
create policy dishes_read on public.dishes
  for select to authenticated using (true);

drop policy if exists dishes_admin_write on public.dishes;
create policy dishes_admin_write on public.dishes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- ratings ----------

drop policy if exists ratings_read on public.ratings;
create policy ratings_read on public.ratings
  for select to authenticated using (true);

drop policy if exists ratings_write_own on public.ratings;
create policy ratings_write_own on public.ratings
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists ratings_update_own on public.ratings;
create policy ratings_update_own on public.ratings
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists ratings_delete_own on public.ratings;
create policy ratings_delete_own on public.ratings
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------- favorites ----------

drop policy if exists favorites_read_own on public.favorites;
create policy favorites_read_own on public.favorites
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists favorites_insert_own on public.favorites;
create policy favorites_insert_own on public.favorites
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists favorites_delete_own on public.favorites;
create policy favorites_delete_own on public.favorites
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------- wishes ----------

-- 愿望单是共享的：家里人都能看到谁想吃什么
drop policy if exists wishes_read on public.wishes;
create policy wishes_read on public.wishes
  for select to authenticated using (true);

drop policy if exists wishes_insert_own on public.wishes;
create policy wishes_insert_own on public.wishes
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists wishes_update on public.wishes;
create policy wishes_update on public.wishes
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists wishes_delete on public.wishes;
create policy wishes_delete on public.wishes
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------- recipes（仅管理员可见，连是否存在都不给访客探测） ----------

drop policy if exists recipes_admin_only on public.recipes;
create policy recipes_admin_only on public.recipes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- 存储桶 ----------

alter table public.shopping_items enable row level security;

drop policy if exists shopping_items_admin_all on public.shopping_items;
create policy shopping_items_admin_all on public.shopping_items
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

alter table public.support_settings enable row level security;

drop policy if exists support_settings_read on public.support_settings;
create policy support_settings_read on public.support_settings
  for select to authenticated
  using (true);

drop policy if exists support_settings_admin_insert on public.support_settings;
create policy support_settings_admin_insert on public.support_settings
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists support_settings_admin_update on public.support_settings;
create policy support_settings_admin_update on public.support_settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists dish_images_public_read on storage.objects;
create policy dish_images_public_read on storage.objects
  for select using (bucket_id = 'dish-images');

drop policy if exists dish_images_admin_write on storage.objects;
create policy dish_images_admin_write on storage.objects
  for insert to authenticated
  with check (bucket_id = 'dish-images' and public.is_admin());

drop policy if exists dish_images_admin_update on storage.objects;
create policy dish_images_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'dish-images' and public.is_admin());

drop policy if exists dish_images_admin_delete on storage.objects;
create policy dish_images_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'dish-images' and public.is_admin());

drop policy if exists support_images_public_read on storage.objects;
create policy support_images_public_read on storage.objects
  for select using (bucket_id = 'support-images');

drop policy if exists support_images_admin_write on storage.objects;
create policy support_images_admin_write on storage.objects
  for insert to authenticated
  with check (bucket_id = 'support-images' and public.is_admin());

drop policy if exists support_images_admin_update on storage.objects;
create policy support_images_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'support-images' and public.is_admin());

drop policy if exists support_images_admin_delete on storage.objects;
create policy support_images_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'support-images' and public.is_admin());

drop policy if exists recipe_images_admin_read on storage.objects;
create policy recipe_images_admin_read on storage.objects
  for select to authenticated
  using (bucket_id = 'recipe-images' and public.is_admin());

drop policy if exists recipe_images_admin_write on storage.objects;
create policy recipe_images_admin_write on storage.objects
  for insert to authenticated
  with check (bucket_id = 'recipe-images' and public.is_admin());

drop policy if exists recipe_images_admin_delete on storage.objects;
create policy recipe_images_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'recipe-images' and public.is_admin());

-- ---------- 评论 ----------
alter table public.dish_comments enable row level security;

drop policy if exists comments_read on public.dish_comments;
create policy comments_read on public.dish_comments
  for select to authenticated
  using (true);

drop policy if exists comments_insert_own on public.dish_comments;
create policy comments_insert_own on public.dish_comments
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists comments_delete_own on public.dish_comments;
create policy comments_delete_own on public.dish_comments
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists comments_delete_admin on public.dish_comments;
create policy comments_delete_admin on public.dish_comments
  for delete to authenticated
  using (public.is_admin());

-- ---------- 把你自己设为管理员（注册后执行一次，替换邮箱） ----------
-- update public.profiles set role = 'admin'
-- where id = (select id from auth.users where email = 'you@example.com');
-- 愿望墙公开后，每条愿望需要带上许愿人昵称。
-- 在 Supabase SQL Editor 里执行一次即可（可重复执行）。

alter table public.wishes
  add column if not exists nickname text not null default '家里人';

-- 把已有愿望的昵称回填成各自资料里的昵称
update public.wishes w
set nickname = p.nickname
from public.profiles p
where p.id = w.user_id
  and (w.nickname is null or w.nickname = '家里人');

grant select, insert, update, delete on public.wishes to authenticated;
-- 头像存储桶：每个登录用户只能写自己 user_id 目录下的文件，所有人可读。
-- 在 Supabase SQL Editor 里执行一次即可（可重复执行）。

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists avatars_public_read on storage.objects;
create policy avatars_public_read on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists avatars_insert_own on storage.objects;
create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_update_own on storage.objects;
create policy avatars_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_delete_own on storage.objects;
create policy avatars_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
