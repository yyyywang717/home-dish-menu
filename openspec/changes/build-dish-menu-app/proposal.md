# Proposal

## Why

家里（或小厨房）的菜品信息散落在聊天记录、相册和脑子里：今天有什么菜、上次做是什么时候，没人说得清；家人朋友「想吃」的念头只在群里喊一声就沉底了，谁许了什么愿、有没有做，没有地方记录。微信小程序这条路因为注册不了账号已经走不通（个人原因），而 Web App 在手机和电脑浏览器上都能直接打开，零审核、零安装、可随时分享链接。

这个变更把「菜单」变成一个家人朋友都能打开、能收藏能评分能点菜许愿的网站，同时给管理员一套真登录保护的后台，用来维护菜品、图片、描述和菜谱。

## What Changes

- **访客端（手机 + 桌面浏览器）**：按分类浏览菜品、搜索、看菜品详情（图片、描述、上架日期、平均分、被点记录）、收藏、打分。
- **菜品不涉及价格**：整套流程不出现任何价格字段与价格展示。
- **愿望单合并**：「点这道菜」与「菜单外自由许愿」进同一个列表——点具体菜只存菜品引用，自由许愿只存文本；同一人同一天点同一道菜只记一次。
- **管理员控制台（真登录账号）**：菜品与分类的增删改、图片上传、描述维护、置顶与排序、愿望单处理（删除 / 一键转为菜品）。
- **菜谱模块**：仅管理员可见，记录菜名、图片、分类、简介、食材清单、有序做法步骤、备注，可关联到某道菜品。
- **日期语义**：菜品上架日期（录入时间）+ 每次点菜的日期历史（详情页显示「上次被点 N 天前」「共被点 N 次」）。
- **后端**：Supabase（Postgres + 匿名登录 + Storage），权限写在数据库行级策略里，不是前端隐藏按钮。
- **BREAKING**：取代 `bootstrap-web-app-foundation`。其 `checkin-record` / `content-browse` 能力被本次需求整体替换，`app-shell` / `data-access` 的假设（localStorage 单机）不再成立，旧变更标记为 superseded。

## Capabilities

### New Capabilities

- `app-shell`：手机底部标签 / 桌面侧栏的响应式骨架、低饱和主题与动效基调、PWA 可安装与离线壳。
- `dish-catalog`：分类导航、搜索、菜品列表与详情、置顶排序的展示规则。
- `guest-interactions`：匿名访客身份、收藏、1–5 星评分与平均分展示。
- `wishlist`：点菜与自由许愿合并的愿望单，含去重规则、可见范围与状态呈现。
- `menu-admin`：管理员登录、菜品与分类 CRUD、图片上传、置顶排序、愿望单处置（删除 / 转为菜品）。
- `recipes`：管理员专属菜谱的增删改查与菜品关联，对非管理员完全不可读。

### Modified Capabilities

（无。项目 `openspec/specs/` 目前为空，本次全部为新增能力。）

## Impact

- **新增代码**：项目根新建 Vite + React + TypeScript 单页应用（`src/`），含 `MenuBackend` 数据访问接口与两套实现（`supabaseBackend` 生产 / `localBackend` 本地演示）。
- **新增外部依赖**：Supabase 项目（Postgres、Auth 匿名登录、Storage 桶 `dish-images` 与 `recipe-images`）、`@supabase/supabase-js`。
- **需要用户操作**：注册 Supabase 并创建项目，提供 `Project URL` 与 `anon key`；`service_role` key 不得出现在前端或提交记录中。
- **数据库**：新增 `categories`、`dishes`、`ratings`、`favorites`、`wishes`、`recipes`、`profiles` 七张表与行级策略。
- **部署**：静态站点（Supabase 托管前端或任意静态托管），需配置 SPA 回退，故路由采用 hash。
- **不在本次范围**：价格与支付、外卖配送、多语言、公开评论区、菜品排行榜、微信小程序。
