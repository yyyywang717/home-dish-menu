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
