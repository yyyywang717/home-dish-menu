# Design

## Context

空仓库，目标形态从微信小程序改为移动优先 Web App（PWA）。本机环境已确认：Node v26.13.1、npm 11.20.0、Chrome 158.0.8127.88 可无头启动；**npm 全局缓存目录 `~/.npm` 在工作区外，写入被沙箱拒绝**（报 `sudo chown -R 501:20 /Users/lilitou/.npm`），因此 npm 缓存必须落在项目内。动机见 `proposal.md`，行为契约见 `specs/`。

## Goals / Non-Goals

**Goals:**

- 手机浏览器打开即用，可添加到主屏幕，不需任何账号、审核或后端。
- 数据层与 UI 解耦，且**能在纯 Node 下被单测**。
- 「完成」可由三条可执行命令证明：结构校验、单元测试、真实渲染截图。

**Non-Goals:**

- 不引入路由库、UI 组件库、状态管理库。
- 不做服务端、登录、多设备同步、真实内容源。
- 不做原生 App 打包（后续可用 Capacitor 套壳，代码不变）。

## Decisions

### D1. Vite + React + TypeScript，路由自己写

4 个页面 + 一个详情页的规模，react-router 带来的收益低于其配置与版本面。自己写一个约 60 行的 hash 路由：

- **用 hash（`#/record`）而不是 History API**：静态托管无需任何 rewrite 规则，`vite preview`、`file://`、GitHub Pages 全都能直接跑，刷新不会 404。代价是地址里有 `#`，可接受。
- 路由表集中在一个 `routes.ts`，`path → 组件` 的映射表 + `match(path)` 解析参数；跳转统一走 `navigate(path)`，避免散落 `location.hash = ...`。

备选：History API + Netlify/Vercel rewrite 配置 —— 多一个部署平台依赖，换来更干净的 URL，不值得在骨架阶段引入。

### D2. 数据层：`createStore(adapter)`，工厂 + 可注入适配器

```ts
// src/data/index.ts
export function createStore(adapter: StorageAdapter): Store
```

上层只认 `Store` 接口（`listContent` / `getContent` / `listCheckins` / `checkin` / `getTodayCheckin` / `mode`），适配器只需实现 `read(key)` / `write(key, value)`。页面注入 `localStorageAdapter`；单测注入 `memoryAdapter`。这条决策从小程序提案原样继承，理由已被验证过一次：它同时买到「可测」与「可换后端」。

备选：页面直接调 `window.localStorage` —— 省一个抽象层，但单测就得模拟 `window`，且以后接后端要改所有页面。

### D3. 存储 key 版本化 + 损坏降级

key 形如 `app:v1:checkins`。读写时 `JSON.parse` 包 try/catch：解析失败当作空集合返回，并覆盖写入合法值。版本前缀让将来结构迁移有落点（读旧 key、迁移、写新 key），也避免测试之间互相污染。

### D4. 打卡幂等放在数据层，用设备本地日期

`checkin()` 先按 `YYYY-MM-DD`（本地时区，自己拼 `getFullYear/getMonth/getDate`，**不用 `toISOString()`**，它是 UTC，会让晚上打卡归到第二天）查已有记录，命中则返回已有记录。放在数据层而非按钮层，连点、返回重进、多标签页都落在同一条规则上。

### D5. 列表四态用单一枚举驱动

`status: 'loading' | 'ready' | 'empty' | 'error'`，WXML 时代的分支条件换成 `switch`。避免 `list.length > 0 && !loading && !error` 这类组合条件漏掉中间态。

### D6. 可测性接缝：`?debug=empty|error` 只在开发构建生效

要验证「空列表」和「加载失败」两态，不能靠手动改代码。数据层接受一个 `debug` 覆盖参数（`import.meta.env.DEV` 时才解析 URL 上的 `?debug=`），强制返回空数组或抛错。生产构建里这个分支被静态剔除，不会泄漏成攻击面。

### D7. 测试策略：Node 原生跑 `.ts`，不引 Vitest

已实测 Node v26.13.1 可直接执行带类型注解的 `.ts` 测试文件（`node --test a.test.ts` 通过，耗时 78ms）。因此：

- `tests/*.test.ts` 用 `node:test` + `node:assert`，跑数据层、日期工具、状态归约 —— **零测试框架依赖、零编译步骤**。
- UI 不写组件测试（需要 jsdom + 渲染器，等于引 Vitest 全家桶），改由 Chrome 无头截图 + `--dump-dom` 断言关键文案。风险被 D2 的抽象层挡住大半：UI 只剩接线。
- `scripts/validate.ts` 用同一个 Node 直接跑，检查路由表与跳转引用、manifest 图标文件存在。

备选：Vitest + React Testing Library —— 组件级覆盖率更高，但要多 5 个依赖与一份配置，在骨架阶段性价比低。若 UI 逻辑变复杂，再引不迟。

### D8. 样式：CSS 变量 + 单一 `app.css`，移动优先

- 颜色/间距全部走 `--color-*` / `--space-*` 变量，暗色用 `@media (prefers-color-scheme: dark)` 覆盖，不逐页改色。
- 布局用 `100dvh` + `env(safe-area-inset-bottom)`，避免 iOS 刘海与浏览器工具栏吞掉底部导航。
- 底部导航 `position: fixed`，主内容区 `padding-bottom` 预留其高度。

备选：Tailwind —— 需要构建插件与一类新语法，当前页面量级手写 CSS 更快更可控。

### D9. PWA：手写 manifest + 极简 SW，不引 `vite-plugin-pwa`

- `manifest.webmanifest`：名称、`display: standalone`、`start_url`、主题色、192/512 图标。
- `sw.js`：仅缓存 app shell（构建产物列表由 Vite 生成的文件名注入，或简单用 cache-first + 版本号）。**只在生产构建注册**，`npm run dev` 下不注册，避免开发时被缓存粘住。
- 更新策略：`skipWaiting` + 版本化 cache 名，新 SW 激活时删旧 cache。

备选：`vite-plugin-pwa` + Workbox —— 功能齐全（预缓存清单、路由策略），但引入一整套 Workbox 运行时；当前只需「壳能离线打开」，手写 40 行足够。

### D10. 图标与资源：纯 CSS/内联 SVG，不引图片资源

tab 图标用内联 SVG（`currentColor` 描边），随主题变色且无额外请求；`public/` 下只放 manifest 图标（可先用纯色方块 PNG 生成，脚本一行）。

### D11. 验证链三条，全部可无人值守执行

1. `node scripts/validate.ts` —— 路由表 ↔ 跳转引用一致、manifest 图标存在、每个路由组件文件存在。
2. `node --test tests/` —— 数据层与工具函数行为。
3. `npm run build && npm run preview` + Chrome 无头：
   - `--screenshot` 取四张图（首页/记录/我的/详情）
   - `--dump-dom` 断言关键文案存在（例如首页标题、打卡按钮文案）

第三条给出的是真实渲染结果，不是「我觉得应该能跑」。

## Risks / Trade-offs

- **SW 缓存导致改了代码看不到更新** → 只在生产注册、版本化 cache 名、`skipWaiting` + `clients.claim`；开发时用 `npm run dev` 不受影响。
- **`localStorage` 在隐私模式/禁用时写入被拒** → 捕获异常后降级为内存适配器，并在「我的」页标注「本次会话有效」（已写进 `data-access` 规格）。
- **多标签页同时打卡仍可能竞态**（读-判-写非原子）→ 写前重读一次，接受 last-write-wins；单机工具场景可接受，已在设计里明确记录而非假装解决。
- **`?debug=` 接缝** → 仅 DEV 生效，生产构建被 tree-shake。
- **无后端意味着换设备数据不同步** → 属于下一阶段；`Store` 接口已经为 `http` 适配器留位。
- **无头截图只能证明渲染，不能证明交互** → 交互结果由数据层单测覆盖；需要真点一遍时再引 Playwright（单独决策）。

## Migration Plan

本次为新建工程。从小程序提案迁移的映射（旧变更已标记 superseded）：

| 旧（小程序） | 新（Web） |
|---|---|
| `pages/*` + `app.json` 页面注册 | `src/pages/*` + `routes.ts` 路由表 |
| tabBar | 底部导航组件 |
| `wx.getStorageSync` 适配器 | `localStorage` 适配器 |
| `scripts/validate.js`（四件套 + 跳转目标） | `scripts/validate.ts`（路由表 + 跳转引用 + manifest） |
| 开发者工具预览 | Chrome 无头截图 |

回滚：本变更不触碰任何既有系统，回滚即删除新增文件。

## Open Questions

- 内容数据的真实来源（自建 JSON / 静态 Markdown / 第三方接口）——不影响页面与 `Store` 契约。
- 部署目标（Vercel / Cloudflare Pages / 自建）——`npm run build` 产物是纯静态，三处都能放。
- 打卡是否需要连续天数、日历视图、备注——属于 `checkin-record` 的增量变更。
