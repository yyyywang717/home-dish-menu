# Proposal

> **状态：已被 `build-dish-menu-app` 取代（2026-12-02）。**
> 原因：产品需求从「打卡 + 内容浏览」改为「点菜 / 愿望单 / 菜谱后台」，需要共享后端（Supabase）与管理员真登录，`checkin-record`、`content-browse` 两个能力被整体替换，`app-shell` 与 `data-access` 的单机假设（localStorage）不再成立。
> 保留价值：hash 路由、可注入数据适配器、本地日期幂等、四态渲染、手写 SW 等设计决策已迁移到新变更的 `design.md`；本变更未实现任何代码。

## Why

微信小程序账号暂时注册不了，但产品本身不该因此停摆：壳换了，能力和数据模型都不变。移动优先的 Web App（PWA）是当前唯一不需要任何人批准就能上线到用户手机上的形态——而且它是唯一一种我能在本机真正跑起来、点一遍、截图为证的形态，这直接决定「完成」能否被证明。

## What Changes

- 新建 Vite + React + TypeScript 工程，构建产物为纯静态文件（无服务端依赖、无数据库）。
- 壳层：hash 路由 + 底部三 tab（**首页** / **记录** / **我的**）+ 内容详情页；路由表集中声明，页面跳转只能引用表内路径。
- 数据层：`createStore(adapter)` 工厂 + 可注入适配器（`localStorage` / `memory` / 将来的 `http`），所有接口返回 Promise。
- 「打卡记录」闭环：今日状态、打卡幂等、历史列表、空态与错误重试。
- 「内容浏览」闭环：列表四态（加载/有内容/空/失败）、详情按 `id` 独立取数、内容不存在提示。
- PWA 外壳：`manifest.webmanifest` + 极简 service worker，支持「添加到主屏幕」与离线打开壳层。
- 验证链三条：`node --test`（Node 26 原生执行 `.ts`，无需编译）、`scripts/validate.ts`（路由表与资源引用一致性）、Chrome 无头截图（真实渲染证据）。

明确**不做**：后端服务、账号体系、跨设备同步、真实内容源、UI 组件库、原生 App 打包。

## Capabilities

### New Capabilities

- `app-shell`: Web App 壳层——路由、底部导航、页面装载与深链接、PWA 可安装性。
- `data-access`: 统一异步数据接口与可替换存储适配器、本地持久化与损坏降级。
- `checkin-record`: 打卡记录——今日状态、幂等写入、历史列表。
- `content-browse`: 内容浏览——列表四态、详情取数、缺失内容处理。

### Modified Capabilities

无（全新工程）。本变更取代 `bootstrap-miniprogram-foundation`，其数据层与领域行为规格原样迁移，壳层规格按 Web 形态重写。

## Impact

- 新增：`src/`（`app/`、`pages/`、`data/`、`utils/`）、`scripts/`、`tests/`、`public/`、`package.json`、`vite.config.ts`、`tsconfig.json`、`.npmrc`。
- 依赖：构建期 `vite` + `@vitejs/plugin-react` + `typescript` + `react`/`react-dom`；运行时无额外依赖（不引入路由库与 UI 库）。
- 环境：本机 npm 全局缓存目录受沙箱限制，改用项目内 `.npm-cache`（`.npmrc` 指定），不影响仓库产物。
- 部署：任意静态托管（Vercel / Cloudflare Pages / GitHub Pages）或本地 `npm run dev` 手机同网访问；不涉及域名备案。
- 既有系统：无。
