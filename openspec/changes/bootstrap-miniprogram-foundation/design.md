# Design

## Context

全新工程，空目录起步。已知约束：技术栈为原生小程序 + 云开发；**尚无 AppID**，因此云开发链路本次无法端到端跑通；开发者工具刚装到 `/Applications/wechatwebdevtools.app`。动机见 `proposal.md`，行为契约见 `specs/`。

## Goals / Non-Goals

**Goals:**

- 一个 `git clone` 后无需 `npm install` 就能在开发者工具里打开并预览的工程。
- 数据层与 UI 解耦：换存储后端不改页面代码，且数据层能在纯 Node 环境被单测覆盖。
- 「完成」可被机器验证：一条命令跑完结构校验 + 逻辑单测。

**Non-Goals:**

- 不引入构建工具、npm 运行时依赖、第三方 UI 组件库。
- 不做云开发真实读写、登录、支付、订阅消息。
- 不做跨端（H5/App）适配。

## Decisions

### D1. 原生小程序而非 uni-app / Taro

零构建是这里最大的收益：没有 `npm install`、没有编译产物、没有 node_modules 污染，DevTools 打开即运行，改一行代码立刻生效。代价是放弃多端复用；但当前只有微信端一个目标，跨端属于过早优化。若将来确需多端，页面逻辑集中在 `data/` 与少量工具函数，迁移面可控。

### D2. 目录布局：`miniprogram/` 为小程序根

```
project.config.json        # miniprogramRoot: "miniprogram/"
miniprogram/
  app.js app.json app.wxss
  pages/home/  pages/record/  pages/mine/  pages/detail/
  data/       # 数据层（门面 + 适配器）
  utils/
cloudfunctions/            # 云函数占位
scripts/validate.js        # 结构校验
tests/                     # node:test 单测
openspec/                  # 规格与变更
```

小程序根独立于仓库根，避免把 `openspec/`、`tests/`、`scripts/` 打进小程序包，也让 `project.config.json` 与云开发默认布局（`miniprogramRoot` + `cloudfunctionRoot`）一致。

### D3. 数据层 = 门面 + 可注入的存储适配器

`data/index.js` 暴露业务语义接口（`listContent` / `getContent` / `listCheckins` / `checkin` / `getTodayCheckin`），内部只依赖一个 `storage` 适配器，适配器由调用方注入：

```js
// data/index.js
module.exports = function createStore(storage) { /* ... */ }
```

- 页面通过 `createStore(require('./data/adapters/wechat'))` 拿到实例，适配器把 `wx.getStorageSync/setStorageSync` 包成 Promise。
- 单测通过 `createStore(require('./data/adapters/memory'))` 拿到内存实例，**无需 mock 全局 `wx`，无需开发者工具即可运行**。

这是整个设计里最关键的一条：它同时解决了"可测试"与"可替换后端"。备选方案是直接调用 `wx.*` 再在测试里 stub 全局对象——测试能跑但耦合脚手架，且云端切换仍要改页面，故不取。

### D4. 存储 key 版本化

key 形如 `app:v1:checkins`、`app:v1:content`。版本前缀让将来结构变更可以做迁移而不是清库；同时也让测试之间互不干扰（每个测试用独立内存适配器）。

### D5. 打卡幂等由数据层保证

`checkin()` 先按本地日期 `YYYY-MM-DD` 查已有记录，命中则原样返回已有记录（不报错、不追加）。幂等放在数据层而不是按钮层：连点、返回重进、将来多端同步都指向同一条规则。日期使用设备本地时区计算，不使用 UTC，避免"晚上 11 点打卡算到明天"。

### D6. 状态四态显式建模

列表页统一用 `status: 'loading' | 'ready' | 'empty' | 'error'` 驱动 WXML 分支，而不是用 `list.length > 0` 加若干布尔量拼条件。四态是 spec 要求的可观察行为，用单一枚举能保证不会出现"空白且没有提示"的中间态。

### D7. tabBar 只用文字，不引入图标文件

原生 tabBar 的 `iconPath` 可选；省略后就是纯文字 tab。避免为两个占位 PNG 去引二进制资源或写图片生成脚本。视觉朴素，但零依赖、无 404 图标风险。后续要图标时只需补 PNG 并在 `app.json` 加 `iconPath`，不影响其它设计。

### D8. 验证三条腿

1. `node --test tests/` —— 数据层行为（幂等、跨天、损坏数据降级、Promise 语义）。
2. `node scripts/validate.js` —— `app.json` 可解析、每个注册页面有 `.js/.json/.wxml/.wxss`、`wx.navigateTo/switchTab/redirectTo` 的目标都在注册列表内。
3. 开发者工具实机加载 —— 用 CLI `open --project` 打开工程确认能编译渲染；若 CLI 的服务端口未开，则回退为人工截图确认（并在交付说明中写明证据来自哪一步）。

前两条可在 CI/终端无人值守执行，第三条需要 GUI。

### D9. 样式：rpx + CSS 变量

`app.wxss` 定义一组颜色/间距变量（`--color-bg` / `--color-text` / `--space-3` 等），页面只引用变量。配合 `@media (prefers-color-scheme: dark)` 做暗色适配，避免后期逐页改色。

## Risks / Trade-offs

- **无 AppID 导致云开发本次不可验证** → 数据层保持"本地实现为默认、云端实现同签名占位"；交付时在「我的」页显式标注当前数据模式，不假装云端已通。
- **DevTools CLI 需手动开启服务端口**（设置 → 安全设置 → 服务端口），自动化可能被卡 → 已准备人工验证回退，不把 CLI 成功当作唯一验收标准。
- **纯文字 tabBar 观感偏素** → 接受；换取零二进制资源与零构建。
- **本地存储上限约 10MB 且清缓存即丢** → 当前数据量（打卡+示例内容）远低于上限；真实内容源接入时应迁到云端，属于后续变更。
- **幂等依赖设备本地日期** → 用户改系统时间可绕过；单机工具类场景可接受，不做防作弊。

## Migration Plan

本次是新建工程，无迁移。拿到 AppID 后的升级路径（记录在此，不在本次执行）：

1. `project.config.json` 填入 `appid`。
2. `app.js` 中 `wx.cloud.init({ env: '<env-id>', traceUser: true })`。
3. `data/index.js` 的实例化处把适配器从 `adapters/wechat` 换成 `adapters/cloud`。
4. 补 `cloudfunctions/` 下的真实实现，并开库建集合。

回滚：删掉 `data/adapters/cloud.js` 的接线即可回到本地模式，页面无需改动。

## Open Questions

- 内容数据的真实来源（自建 CMS / 云数据库集合 / 第三方接口）——不影响当前页面与数据层契约。
- 打卡是否需要备注、连续天数、日历视图——属于 `checkin-record` 的增量需求，届时按约定另起变更。
