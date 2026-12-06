# Supabase 接入手册

前端已经写好了 `MenuBackend` 接口，但 `supabaseBackend` 还没实现——这一份是「你自己注册项目时该怎么做」的步骤，以及之后接代码时要对的表。

## 一、建项目

1. 到 [supabase.com](https://supabase.com) 注册，新建项目（免费档够用）
2. 记下两个值：**Project URL**、**anon public key**（Settings → API）
3. `service_role` key 只给服务端用，**绝对不要**写进前端或提交到仓库

## 二、建表建策略

在 SQL Editor 里按顺序执行：

1. `supabase/schema.sql`（表、索引、`dish_stats` 视图、触发器、存储桶）
2. `supabase/policies.sql`（开启 RLS、`is_admin()`、各表策略、存储桶策略）

执行完确认：`select tablename, rowsecurity from pg_tables where schemaname='public';` 七张表都应是 `true`。

## 三、打开匿名登录

Authentication → Providers → **Anonymous sign-ins** 打开。
家里人打开网站时前端会调 `signInAnonymously()`，不需要注册，但每个人会有独立的 `auth.uid()`，收藏和评分才分得开。

## 四、把你自己的账号设成管理员

1. 在 Authentication → Users 里用邮箱密码注册你自己（或页面上用 `signUp`）
2. 到 SQL Editor 执行（把邮箱换成你的）：

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

3. 确认：`select id, nickname, role from public.profiles;` 你这一行应是 `admin`，家里其他人是 `guest`。

> `policies.sql` 里对 `profiles.role` 做了 `revoke update`，所以访客就算直接调接口也改不了自己的角色。

## 五、告诉前端这两个值

项目根目录新建 `.env.local`：

```bash
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

> anon key 是公开的（能放进前端），但数据库能不能写由 RLS 决定，不是靠藏 key。

## 六、接代码时要对的表

| 前端方法 | 表 / 视图 | 说明 |
| --- | --- | --- |
| `listDishes` | `dishes` + `dish_stats` | 两表按 id 合并，一次查询分页 24 条 |
| `saveDish` / `deleteDish` | `dishes` | 仅 `is_admin()`；删除靠外键 `on delete cascade` 清收藏/评分/愿望 |
| `toggleFavorite` | `favorites` | 主键 `(dish_id, user_id)`，先查再插/删 |
| `rateDish` | `ratings` | `upsert` 到 `(dish_id, user_id)`，score 限 1–5 |
| `createWish` | `wishes` | 同日同菜靠部分唯一索引拦；自由文本不拦 |
| `setWishStatus` | `wishes.status` | 管理员或本人可改 |
| `listRecipes` / `saveRecipe` / `deleteRecipe` | `recipes` | 仅管理员可读写，访客连查询都返回空 |
| `uploadImage` | Storage `dish-images` / `recipe-images` | 前端先压到最长边 1600、JPEG 0.82 |

## 七、验证清单（接完代码后跑）

- [ ] 访客（未登录）打开网站：能看菜单，点收藏后 `favorites` 多一行且 `user_id` 是自己的匿名 uid
- [ ] 访客直接 `insert into dishes`：被 RLS 拒绝
- [ ] 访客 `select * from recipes`：返回空（不是报错泄露表结构）
- [ ] 两个不同浏览器分别收藏同一道菜：`favorites` 两行，详情页「被点次数」按愿望统计而不是收藏
- [ ] 管理员登录：能改菜、能看菜谱
- [ ] 管理员上传图片：`dish-images` 有对象，访客能直接打开图片链接

## 八、常见坑

- 忘了开 Anonymous sign-ins：前端 `signInAnonymously()` 报 `Anonymous sign-ins are disabled`
- 忘了执行 `policies.sql`：表默认没有 RLS 策略时，`authenticated` 读写全被拒，页面看起来「一直加载失败」
- 时区：`wish_date` 用 `(now() at time zone 'Asia/Shanghai')::date`，不要用 `now()::date`（UTC 会跨日）
- 本地演示数据在 `localStorage['dish-menu:v1']`，接上 Supabase 后这份数据不会自动迁移
