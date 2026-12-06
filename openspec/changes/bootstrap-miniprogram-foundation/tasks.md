# Tasks

## 1. 工程骨架与结构校验

- [ ] 1.1 创建 `project.config.json`（`miniprogramRoot: "miniprogram/"`、`cloudfunctionRoot: "cloudfunctions/"`、占位 appid）、`miniprogram/app.json`、`app.js`、`app.wxss`、`sitemap.json`；验证：`node -e "JSON.parse(require('fs').readFileSync('project.config.json'))"` 与 `miniprogram/app.json` 均无异常，且 `miniprogram/` 下四类文件齐全
- [ ] 1.2 编写 `scripts/validate.js`：校验 `app.json` 可解析、每个注册页面具备 `.js/.json/.wxml/.wxss`、扫描 `wx.navigateTo|switchTab|redirectTo|reLaunch` 的目标路径均在注册列表内；验证：故意在某页面加入 `wx.navigateTo({url:'/pages/nope/index'})` 时脚本退出码非 0 并打印该路径，移除后退出码为 0
- [ ] 1.3 补齐 `cloudfunctions/` 占位目录与 `.gitignore`（排除 `.tooling/`、`node_modules/`、开发者工具私有配置）；验证：`git status --short` 中不出现 `.tooling/`

## 2. 数据层

- [ ] 2.1 实现 `miniprogram/data/index.js` 门面（`createStore(storage)` → `listContent/getContent/listCheckins/checkin/getTodayCheckin`），所有接口返回 Promise，失败以 rejected Promise 携带可读错误；验证：`node --test tests/data.test.js` 中「接口返回 Promise」「失败时 reject 且带 message」两条用例通过
- [ ] 2.2 实现版本化存储 key（`app:v1:checkins`、`app:v1:content`）与本地损坏数据降级（解析失败返回空集合而非抛出）；验证：单测注入返回非法 JSON 的内存适配器，断言得到 `[]` 且随后写入成功
- [ ] 2.3 实现打卡幂等：按设备本地日期 `YYYY-MM-DD` 判定，同一天重复写入返回已有记录且不追加；验证：单测连续调用 `checkin()` 两次后 `listCheckins()` 长度为 1，且第二次返回记录 id 与第一次相同
- [ ] 2.4 实现 `miniprogram/data/adapters/memory.js`（测试用）与 `miniprogram/data/adapters/wechat.js`（`wx.getStorageSync/setStorageSync` 的 Promise 包装）；验证：`node --test tests/` 全部通过，且 `wechat.js` 未被单测直接引用（测试不依赖全局 `wx`）

## 3. 壳层页面与全局样式

- [ ] 3.1 建立 `pages/home`、`pages/record`、`pages/mine`、`pages/detail` 四套页面文件并在 `app.json` 注册 tabBar（三个 tab，纯文字，无图标）；验证：`node scripts/validate.js` 退出码 0
- [ ] 3.2 在 `app.wxss` 定义颜色/间距 CSS 变量与 `prefers-color-scheme: dark` 覆盖；验证：三个页面均只引用变量（`grep -c "var(--" miniprogram/pages/*/*.wxss` 均大于 0），无硬编码十六进制色值出现在页面 wxss 中
- [ ] 3.3 页面统一使用 `status: 'loading' | 'ready' | 'empty' | 'error'` 四态渲染；验证：`grep -rn "status === '" miniprogram/pages` 覆盖四个状态分支，且 `tests/pages-state.test.js`（对状态归约函数）通过

## 4. 打卡模块接线

- [ ] 4.1 「记录」页接线数据层：今日状态、打卡按钮、历史列表、错误重试；验证：`node --test tests/` 中打卡相关用例通过，且模拟器连续点击两次打卡后列表只增加一条（截图或 CLI 日志为证）
- [ ] 4.2 打卡按钮在「今日已打卡」时禁用并显示已完成样式；验证：模拟器中的按钮呈现禁用态，点击无新增记录
- [ ] 4.3 记录页为历史列表补充空态文案；验证：清空本地存储后进入记录页，展示空态文案而非空白区域

## 5. 内容浏览接线

- [ ] 5.1 「首页」列表接线数据层，覆盖加载中/有内容/空列表/加载失败（含重试）四态；验证：在模拟器中通过临时把数据源改为返回空数组/抛错，分别观察到空态与错误态，点重试恢复正常
- [ ] 5.2 「详情」页按页面参数 `id` 独立取数，展示标题与正文，标识不存在时提示并提供返回；验证：模拟器直接打开 `/pages/detail/index?id=nonexistent` 展示「内容不存在或已移除」

## 6. 我的页与说明文档

- [ ] 6.1 「我的」页展示当前数据模式（本地/云端）与版本号；验证：无 AppID 启动时页面显示「本地模式」
- [ ] 6.2 编写 `README.md`：如何在开发者工具打开、如何跑验证、AppID 与环境 ID 到位后的启用步骤；验证：按 README 逐条执行命令，每条都可成功运行

## 7. 集成验证

- [ ] 7.1 跑完整验证链：`node scripts/validate.js` 与 `node --test tests/` 全绿；验证：粘贴两条命令的退出码与输出摘要
- [ ] 7.2 用开发者工具 CLI（或人工）打开工程确认可编译渲染，四个页面均可访问；验证：模拟器截图/CLI 输出，作为「跑起来」的证据

## Workflow follow-up

- 经用户确认后执行 `openspec apply`，按任务顺序落地。
- 实现完成后按项目约定归档：`openspec archive bootstrap-miniprogram-foundation`。
