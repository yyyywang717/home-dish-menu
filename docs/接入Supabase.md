# 接入 Supabase（手把手）

当前应用只有「本地后端」：数据存在浏览器 localStorage 里，换设备就看不到。
接上 Supabase 后，家人朋友打开同一个网址就能共享菜单、收藏、愿望和评论。

> 分工：第 1–5 步需要你本人操作（要注册账号、能拿到密钥）；第 6 步之后是我来做。

---

## 1. 注册并创建项目

1. 打开 https://supabase.com ，用 GitHub 或邮箱注册。
2. 点 **New project**：
   - Name：`home-menu`（随便）
   - Database Password：设一个强密码，**记下来**（以后迁移数据库要用）
   - Region：选 `Southeast Asia (Singapore)` 或 `Northeast Asia (Tokyo)`，离你近
3. 等 1–2 分钟，项目状态变成绿色 **Healthy**。

## 2. 拿两个值

左侧 **Project Settings → API**：

| 名称 | 用途 | 能不能公开 |
|---|---|---|
| **Project URL** | 形如 `https://abcd1234.supabase.co` | 可以 |
| **anon public** | 一长串 JWT | 可以（受 RLS 保护） |
| service_role | 后台密钥 | **绝对不能**给对方，也不要粘到聊天里 |

把 URL 和 anon key 发我即可。

## 3. 建表（复制粘贴执行）

左侧 **SQL Editor → New query**，执行仓库里的两个文件，**顺序不能反**：

1. 打开 `supabase/schema.sql`，整段粘贴 → **Run**
2. 打开 `supabase/policies.sql`，整段粘贴 → **Run**

> 如果两段都返回 `Success. No rows returned` 就对了。
> 报错 `relation already exists` 通常说明重复执行过，可忽略；其他报错把原文发我。

## 4. 打开匿名登录

左侧 **Authentication → Sign In / Providers → Anonymous sign-ins → Enable**，保存。

（访客不用注册就能收藏、许愿、评论，靠的就是这个。）

## 5. 建管理员账号

1. **Authentication → Users → Add user → Create new user**：
   - Email：你的邮箱
   - Password：你的密码
   - 勾上 **Auto Confirm User**
2. 回到 **SQL Editor** 执行（把邮箱换成你刚建的）：

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = '你的邮箱@example.com');
```

执行后应当显示 `Success. 1 row affected`。登录时用这个邮箱 + 密码。

## 6. 我来做的部分（拿到密钥后）

1. 新建 `src/data/supabaseBackend.ts`，实现与 `MenuBackend` 相同的一组方法；
2. `src/data/createBackend.ts` 按 `VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY` 自动切换，没配就继续用本地后端；
3. 图片上传改走 Storage（`dish-images` 公开桶、`recipe-images` / `support-images` 按现有策略）；
4. 把评论、采购清单、支持设置、头像也接到对应表；
5. 端到端验证：两台设备（手机 + 电脑）看到同一份数据、愿望/评论实时可见、访客不能改别人的数据。

> 这部分属于「大改动」，按项目约定我会先 `openspec propose` 给你确认，再 `apply`。

## 7. 验收标准

- [ ] 电脑上加一道菜，手机上刷新能看到
- [ ] 手机许愿，电脑的愿望单里有
- [ ] 手机上评论，电脑详情页能看到
- [ ] 换一个浏览器（未登录）打开，不能改菜品、不能删别人的评论
- [ ] 管理员登录后能进「管理」，访客进不去

## 常见问题

- **`Missing Supabase environment variables`**：`.env.local` 没建或没重启 dev server。
- **登录报 `Invalid login credentials`**：账号没建或没勾 Auto Confirm。
- **能读不能写**：policies.sql 没执行，或执行顺序反了（必须先 schema 后 policies）。
- **匿名登录报 `Anonymous sign-ins are disabled`**：第 4 步没开。
- **图片 403**：Storage 桶没建（schema.sql 里有）或 policies 没跑。

---

# Git 仓库（已经帮你做好）

已经执行：

```bash
git init
git add -A
git commit -m "初始化：点菜小程序（本地演示版）"
```

常用命令：

```bash
git status          # 看改了什么
git diff            # 看具体改动
git add -A          # 暂存全部
git commit -m "说明" # 提交一个版本
git log --oneline   # 看历史
```

要回滚某个文件：`git checkout -- 文件路径`。
要回到上一个提交：`git reset --hard HEAD`（会丢未提交改动，慎用）。

想推到 GitHub：先在 GitHub 建空仓库，然后

```bash
git remote add origin git@github.com:你的用户名/仓库名.git
git branch -M main
git push -u origin main
```
