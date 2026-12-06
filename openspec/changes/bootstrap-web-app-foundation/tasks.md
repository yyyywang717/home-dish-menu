# Tasks

## 1. 工程脚手架

- [ ] 1.1 创建 `package.json`、`vite.config.ts`、`tsconfig.json`、`index.html`、`.npmrc`（`cache=.npm-cache`）、`.gitignore`（排除 `node_modules/`、`dist/`、`.npm-cache/`、`.tooling/`）；验证：`npm install` 不再报 `~/.npm` 权限错误，`npm run build` 成功产出 `dist/`
- [ ] 1.2 配置 `dev` / `build` / `preview` / `validate` / `test` 五个 npm script；验证：逐个执行 `npm run validate` 与 `npm test`，退出码均为 0（脚手架阶段允许空跑通过）

## 2. 路由与壳层

- [ ] 2.1 实现 `src/app/routes.ts`（路径→组件映射、`match()` 解析参数）、hash 路由与 `navigate()`、404 兜底页；验证：`npm run validate` 通过，且访问 `#/nope` 的截图显示「页面不存在」与返回首页按钮
- [ ] 2.2 实现底部三 tab 导航（首页/记录/我的）+ 当前项选中态 + `env(safe-area-inset-bottom)` 适配；验证：首屏截图中三项齐全且「首页」呈选中态
- [ ] 2.3 `src/app/app.css` 定义颜色/间距 CSS 变量与 `prefers-color-scheme: dark` 覆盖；验证：`grep -rn "var(--color" src/pages` 每页均有引用，且 `grep -rnE "#[0-9a-fA-F]{6}" src/pages` 无输出
- [ ] 2.4 编写 `scripts/validate.ts`：路由表每条路径对应组件文件存在、代码中 `navigate('...')` 的目标在表内、`public/` 下的 manifest 图标存在；验证：临时在某页写 `navigate('/nope')` 时脚本非零退出并打印该路径，删除后退出码 0

## 3. 数据层

- [ ] 3.1 实现 `src/data/index.ts` 的 `createStore(adapter)` 与 `Store` 接口，全部返回 Promise；验证：`node --test tests/data.test.ts` 中「返回 Promise」「失败时 reject 且带 message」用例通过
- [ ] 3.2 实现 `src/data/adapters/local.ts`、`memory.ts` 与版本化 key（`app:v1:*`）及 JSON 损坏降级；验证：单测注入返回非法 JSON 的适配器，断言得到 `[]` 且随后写入成功
- [ ] 3.3 实现打卡幂等（本地日期 `YYYY-MM-DD`，不使用 `toISOString()`）；验证：单测连续调用 `checkin()` 两次后长度为 1 且返回同一 id；模拟跨天（注入固定时钟）后状态回到未打卡
- [ ] 3.4 实现存储不可用时的内存降级与 `mode: 'local' | 'memory' | 'remote'` 标识；验证：单测传入 `write` 抛错的适配器，断言 store 仍可读写且 `mode === 'memory'`
- [ ] 3.5 实现 `?debug=empty|error` 接缝（仅 `import.meta.env.DEV` 生效）；验证：单测覆盖 debug 解析函数，且生产构建产物中 `grep -c "debug=empty" dist/assets/*.js` 为 0

## 4. 打卡模块接线

- [ ] 4.1 「记录」页接线 store：今日状态、打卡按钮、历史列表、错误重试、空态文案；验证：`--dump-dom` 断言页面含「今日未打卡」与打卡按钮文案，写入后含「今日已打卡」，`docs/evidence/` 中有对应截图
- [ ] 4.2 已打卡时按钮禁用并显示已完成样式；验证：截图中按钮呈禁用态（`disabled` 属性 + 灰化样式），点击不新增记录

## 5. 内容浏览接线

- [ ] 5.1 「首页」列表四态接线；验证：`?debug=empty` 与 `?debug=error` 两张截图分别显示空态文案与「重试」按钮，正常访问显示列表
- [ ] 5.2 「详情」页按地址中的 `id` 独立取数，展示标题与正文，不存在时提示；验证：直接打开 `#/detail?id=nonexistent` 的截图显示「内容不存在或已移除」
- [ ] 5.3 列表项点击跳转到详情且标题一致；验证：`--dump-dom` 断言详情页标题文本等于所点条目标题

## 6. PWA 外壳

- [ ] 6.1 `public/manifest.webmanifest` + 192/512 图标 + `theme-color`，并在 `index.html` 引用；验证：`npm run build` 后 `dist/manifest.webmanifest` 存在且 JSON 可解析，`npm run validate` 通过
- [ ] 6.2 登记生产构建专用 `sw.js`（版本化 cache 名、`skipWaiting`、仅生产注册）；验证：`dist/` 中存在 `sw.js` 且构建产物引用了注册脚本，`npm run dev` 下页面未注册 SW（控制台无注册日志）

## 7. 说明文档与集成验证

- [ ] 7.1 编写 `README.md`：本地启动、手机同网访问、验证命令、部署方式、`data-access` 换后端的改法；验证：按 README 逐条执行命令均可成功
- [ ] 7.2 跑完整验证链并把证据落到 `docs/evidence/`：`npm run validate`、`npm test`、`npm run build`、四张 Chrome 无头截图；验证：粘贴四条命令的退出码与 `docs/evidence/` 文件清单

## Workflow follow-up

- 等用户提供界面思路与图片模版后，按项目约定执行 `openspec apply` 落地；模版若改变页面结构，先更新本变更的规格与设计。
- 实现完成、证据齐备后归档：`openspec archive bootstrap-web-app-foundation`。
