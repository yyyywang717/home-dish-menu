# 今天吃什么 · 家里的点菜小程序

给家里人用的点菜网页：看菜单、收藏、打分、点菜许愿；主理人登录后台改菜单、写菜谱。
手机和电脑浏览器都能开，同一份代码自适应。

- 前端：Vite + React 18 + TypeScript（无 UI 框架，手写 CSS 变量主题）
- 后端：Supabase（Postgres + 匿名登录 + Storage + RLS）；**当前是本地演示模式**，数据只存在浏览器里
- 部署：任意静态托管即可（hash 路由，不需要服务端 rewrite）

## 现在能做什么

访客端：

- 菜单页：分类筛选、搜索（菜名/描述/分类，250ms 防抖）、置顶优先、24 条滚动加载、卡片上直接收藏
- 详情页：大图、分类、平均分、收藏、我想吃、1–5 星评分（谁都能打，显示平均分）、一句话评论（120 字、每人不限条数、只能删自己的）
- 愿望单：一句话许愿、菜单里点「我想吃」也会进来、按待做/已完成/全部筛选
- 收藏页、我的页（匿名访客身份，不用注册；改名字、换头像、支持创作者）
- 深色模式跟随系统；动效只用 200–300ms 的 CSS 过渡

主理人后台（登录后）：

- 菜品：新增、编辑（图片上传会压到最长边 1600、JPEG 0.82）、删除、一键置顶、排序值
- 分类：改名、排序、隐藏（隐藏的不出现在访客分类栏）
- 支持设置：上传/替换/移除微信与支付宝收款码、写感谢文案（成员刷新即见）
- 采购清单：只有你能看；随手加、勾掉变灰沉底、点字就地改、× 删除
- 愿望单：标记完成 / 改回待做 / 删除 / 一键转为菜品（预填名字，保存后自动把那条愿望标成完成）
- 菜谱：仅管理员可见；菜名、分类、简介、封面、备注、关联菜品，食材清单（名称+用量）与有序做法（自动编号、可增删上下移动）

## 本地跑起来

```bash
npm install        # 首次
npm run dev        # http://127.0.0.1:5183
```

演示账号（本地模式内置）：`admin@home.local` / `home123`

想清空本机数据：浏览器控制台执行 `localStorage.removeItem('dish-menu:v1')` 后刷新。

## 验证命令

```bash
npm test                 # 数据层单测（node:test 直接跑 .ts，26 项）
npm run build            # tsc --noEmit + vite build
npm run smoke            # CDP 驱动真实浏览器点按钮，11 项端到端检查（需先 npm run dev）
npm run offline         # 构建并 preview 后验证断网仍能打开外壳
node scripts/shot.mjs "http://127.0.0.1:5183/#/" screenshots/menu-mobile.png 390 844 light mobile
```

截图在 `screenshots/`。

## 目录

```
src/
  app/          路由（hash）、后端/会话注入、调试接缝
  data/         类型、日期（Asia/Shanghai）、排序分页、统计、种子数据、本地后端、图片压缩
  features/     菜单、详情、愿望、收藏、我的、admin/*
  ui/           Toast、图片、星级、空/错/骨架状态、防抖与无限滚动
supabase/       schema.sql（表结构、视图、索引、存储桶）、policies.sql（RLS）
openspec/       需求与变更规格（build-dish-menu-app）
scripts/        shot.mjs（CDP 截图）、smoke.mjs（端到端冒烟）
```

## 接 Supabase（还没做，等你的项目）

1. 到 [supabase.com](https://supabase.com) 注册，新建一个项目（免费档够用）
2. SQL Editor 里依次执行 `supabase/schema.sql`、`supabase/policies.sql`
3. Authentication → Providers 打开 **Anonymous sign-ins**
4. 注册你自己的管理员账号，然后执行 `policies.sql` 末尾的注释 SQL 把它设成 `admin`
5. 项目设置里拿 `Project URL` 和 `anon public` key，写进 `.env.local`：

```bash
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

> `service_role` key 绝对不要放进前端或提交到仓库。

目前 `src/data/createBackend.ts` **只会返回本地实现**；`supabaseBackend` 还没写。所以上面五步是下一个变更的准备工作，写完之后才能跑通 RLS 和跨设备共享。

## 支持创作者

`我的 → 支持创作者` 展示两张收款码（`public/support/wechat.jpg`、`alipay.jpg` 是默认值），长按识别或扫码后由微信/支付宝自行转账。网页端无法直接发起支付，也不做「已支付」判断。换码走 `管理 → 支持设置`，不用改代码。

## 已知限制

- 现在是本地演示：换设备就看不到彼此的收藏和愿望
- 图片目前存在浏览器里（data URL），接 Supabase 后才进 Storage
- PWA 的 Service Worker 只在生产构建里注册（`npm run preview` 或部署后生效）
