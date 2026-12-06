# Design

## Context

项目是全新的空仓库，只初始化了 OpenSpec 骨架，没有任何应用代码，也没有既有用户数据要迁移。动机与范围见 `proposal.md`；行为契约见 `specs/*/spec.md`，本文只记录「怎么实现」与「为什么这么选」。

三条硬约束：

1. 用户因个人原因无法注册微信小程序，因此没有小程序端，只有浏览器端（手机 + 桌面）。
2. 家人朋友要能打开并留下痕迹（收藏、评分、点菜、许愿），所以必须有一个共享后端；前端本地存储无法跨设备。
3. 管理员需要真登录，权限必须在服务端判定，否则「只有我能改」这句话不成立。

本机环境事实（已验证）：Node v26.13.1 可直接执行带类型注解的 `.ts` 测试文件；npm 全局缓存目录在工作区外被沙箱拒绝，必须使用项目内缓存目录；Chrome 可用于无头截图取证。

## Goals / Non-Goals

**Goals:**

- 一份代码同时服务手机与桌面浏览器，布局随视口切换而不维护两套页面。
- 数据库是唯一事实来源：匿名访客、管理员、聚合统计都从同一套表与策略里读。
- 在没有真实 Supabase 项目时仍能本地跑起来看交互与截图（用于评审 UI，不被注册流程阻塞）。
- 菜品从几十道增长到几百道时，列表、搜索、统计都不需要改架构。

**Non-Goals:**

- 不做离线写入与冲突合并（离线只保证壳可打开，写操作需要联网）。
- 不做菜品排行榜、公开评论区、支付、多语言。
- 不做文件级权限的图片删除回收（图片删除只解引用，不做存储清理任务）。
- 不追求 SSR 或 SEO，这是私人菜单，不做搜索引擎收录优化。

## Decisions

### D1 后端选 Supabase（Postgres + Auth + Storage）

需要同时解决四件事：关系型数据（菜品、评分、愿望）、登录（匿名 + 管理员）、图片存储、行级权限。Supabase 一次性提供这四件，且权限用 SQL 表达，可以在数据库层强制。

备选：腾讯云 CloudBase 国内延迟更低，但需要实名认证，用户能否通过未知；Cloudflare Workers + D1 + R2 便宜，但鉴权与存储签名要自己写，多 3–5 天。选 Supabase 是因为它把「最容易写错的部分」（鉴权、权限）变成声明式配置。

### D2 访客用匿名登录，不用邮箱注册

`supabase.auth.signInAnonymously()` 一次调用建立匿名会话，JWT 存在浏览器，天然可被 RLS 用于区分「谁点的菜」。备选是邮箱验证码登录：跨设备保留收藏，但家人打开先要收邮件，摩擦大到多数人直接关页面。设备 UUID 方案（localStorage 生成 ID 直接写库）可被随意伪造，且 RLS 无法信任。

代价：清缓存即新身份，同一人可能重复评分。用数据库唯一约束把「同一身份」卡死，接受跨设备重复这一已知缺口。

### D3 数据访问层抽象为 `MenuBackend` 接口，提供两套实现

接口只暴露业务动作：`listDishes`、`rateDish`、`toggleFavorite`、`addWish`、`deleteWish`、`convertWishToDish`、`saveDish`、`listRecipes` 等。两套实现：

- `supabaseBackend`：生产实现，调用 supabase-js。
- `localBackend`：内存 + localStorage，种子数据，用于本地演示、UI 评审与自动化测试。

理由：用户还没注册 Supabase 项目，若先等注册，整个前端无法验证。有了接口，UI、交互、动效可以立刻在本机跑通并截图，等 URL 与 anon key 到位后只换一行装配代码。备选是直接用 supabase-js 写进组件，代价是本地开发每次都要真库。

### D4 表结构

```
categories(id, name, sort, hidden)
dishes(id, name, category_id, description, image_url,
       pinned bool default false, sort int, created_at, updated_at)
ratings(dish_id, user_id, score smallint check 1..5, updated_at, PK(dish_id,user_id))
favorites(dish_id, user_id, created_at, PK(dish_id,user_id))
wishes(id, user_id, dish_id nullable, free_text nullable,
       wish_date date default (now() at time zone 'Asia/Shanghai')::date,
       status 'open'|'done', created_at,
       CHECK (dish_id IS NOT NULL OR free_text IS NOT NULL))
recipes(id, title, category_id nullable, description, image_url, notes,
        dish_id nullable, ingredients jsonb, steps jsonb, created_at, updated_at)
profiles(id, nickname, role 'admin'|'guest', created_at)
dish_stats  (view: dish_id, avg_score, rating_count, wish_count, last_wished_at)
```

菜谱的食材与做法用 `jsonb` 数组保存（食材为 `{name, amount}` 列表，做法为有序字符串列表），而不是两张子表：它们只随菜谱整体读写、从不跨菜谱查询，子表会多出三次往返和排序字段维护，换不来收益；将来真要按食材统计再抽表也不迟。菜谱与菜品共用一套 `categories`：访客端分类栏只由「拥有可见菜品的分类」推导，因此仅为菜谱新建的分类不会出现在访客端。菜品不设价格字段：用户明确不要菜价，因此表结构里不留 `price` 列，避免以后有人「先加上再说」——没有列就没有歧义。评分聚合用视图而不是在 `dishes` 表上维护冗余计数——菜品规模在千级，实时聚合足够，冗余计数需要触发器并会引入不一致。搜索用 `pg_trgm` 的 GIN 索引 + `ILIKE`，中文按字符 trigram 匹配可用，开销小于全文检索。

### D5 愿望去重下沉为数据库唯一索引

`UNIQUE (user_id, dish_id, wish_date) WHERE dish_id IS NOT NULL` 部分唯一索引。前端也做一次「今天点过了」的提示，但它只是体验层，真正的防线在数据库——两个标签页同时点也只会成功一条。自由文本不去重，索引带 `WHERE dish_id IS NOT NULL` 条件。

`wish_date` 用 `Asia/Shanghai` 的本地日期生成，不用 UTC：否则晚上 8 点后（UTC 已是次日）同一天会被拆成两天。

### D6 权限用 RLS + `is_admin()` 函数

```sql
create function is_admin() returns boolean
language sql security definer stable as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

-- 菜品：所有人可读，仅管理员可写
create policy dishes_read on dishes for select using (true);
create policy dishes_write on dishes for all using (is_admin()) with check (is_admin());
-- 评分：所有人可读聚合；只能写自己的
create policy ratings_read on ratings for select using (true);
create policy ratings_write on ratings for insert with check (user_id = auth.uid());
-- 菜谱：仅管理员
create policy recipes_admin on recipes for all using (is_admin()) with check (is_admin());
```

`profiles` 只能读自己那一行（外加一个公开昵称视图供愿望列表展示）。管理员角色通过 SQL 手动把某账号的 `role` 改为 `admin`，不在界面上提供提权入口。

### D7 图片：Storage 公开读 + 前端压缩

两个公开读、仅管理员写的桶：`dish-images`、`recipe-images`。上传前用 canvas 把最长边压到 1600px、导出 WebP 质量 0.82，手机原图 8MB 通常降到 200–400KB。理由：原图直传既慢又占配额，而菜单展示最大也就是 1200px 宽。备选：服务端图片变换（Supabase 支持 resize 端点），但免费层有限制，先用前端压缩更可控。

### D8 Hash 路由 + 手写 Service Worker

`#/`、`#/dishes/:id`、`#/wishes`、`#/admin/...`。hash 路由不需要服务端 rewrite，静态托管到任何地方都不会刷新 404。SW 只做壳缓存（HTML/JS/CSS + manifest），接口请求不缓存，避免读到过期菜品。备选 History API + rewrite 配置：在静态托管上要靠平台规则，换成别的托管就坏。

### D9 动效只用 CSS transition，不引动画库

统一 200–300ms、`cubic-bezier(.4,0,.2,1)`，列表入场用 `animation-delay` 阶梯错峰；`prefers-reduced-motion` 时关闭位移。引入 framer-motion 会增加 ~40KB gzip 并引入第二套动画语义，对「平滑、克制」这个目标不划算。

### D10 测试策略

- 纯函数单测（`node --test`，直接跑 `.ts`）：本地日期串、愿望去重判定、搜索防抖与匹配、排序比较器、压缩尺寸计算。
- 数据层测试：`localBackend` 上跑同一组行为断言（收藏幂等、评分覆盖、愿望去重）。
- 集成验证：脚本启动 dev server，用无头 Chrome 截图列表页/详情页/愿望页/管理页，作为「真的跑起来了」的证据。
- SQL 策略校验：在 Supabase 项目就绪后跑一段 SQL，确认匿名身份写 `dishes` 被拒。

### D11 分页用 keyset

按 `(pinned desc, sort asc, updated_at desc, id desc)` 取 24 条，下一页带上最后一条的游标。`OFFSET` 在菜品插入后会重复/跳过条目；keyset 不受影响。

### D12 管理端路由与服务端无关

管理路由 `#/admin/*` 在前端也做守卫（未登录跳登录页），但这只是体验；真正的拦截在 RLS。前端守卫写错最多泄露一个空壳页面，不会泄露数据。

## Risks / Trade-offs

- **Supabase 海外延迟**：国内打开首屏可能 200–500ms。→ 壳与字体本地化、图片走 CDN 并懒加载、列表骨架屏，不让用户看到空白。
- **匿名身份可被刷分**：清缓存即新身份，一人可重复打分。→ 接受为已知缺口；同一身份的重复由唯一约束挡住；管理员可删品牌明显的刷分记录。
- **RLS 写错等于裸奔**：策略写宽了一行 `using (true)` 就全开放。→ 策略用 SQL 文件版本化管理，上线前跑「匿名写 dishes 必须失败」的断言测试，而不是靠人工 review。
- **localBackend 与真实后端行为漂移**：本地演示通过不代表 Supabase 通过。→ 接口契约由同一组单测约束，接真库后必须再跑一遍同样的断言。
- **图片配额**：免费层 1GB。→ 前端压缩 + 删除菜品时同时删图；超限时降级为只存外链 URL。
- **没有真实数据前的 UI 判断**：种子数据只有几道菜，看不出「几百道菜」的布局问题。→ localBackend 生成 120 条假数据用于滚动与搜索压测。

## Migration Plan

1. 建 Supabase 项目（用户操作），执行 `supabase/schema.sql` 与 `supabase/policies.sql`，创建两个 Storage 桶。
2. 前端先在 `localBackend` 下完成并验证交互；拿到 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY` 后切换装配。
3. 管理员账号：先用邮箱注册，再用一段 SQL 把 `profiles.role` 置为 `admin`。
4. 回滚：前端是纯静态产物，回滚即重新部署上一版；数据库变更用 `schema.sql` 的新版本，删除桶与表即完全回退（此时无用户数据价值）。

## Open Questions

- 访客昵称是否需要让用户自己改（现在是「访客+随机四位」）？可在愿望列表上线后看是否有人抱怨再定。
- 是否需要「本周被点最多的菜」聚合页？不影响表结构，后续加视图即可。
