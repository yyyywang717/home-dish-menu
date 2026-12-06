# Tasks

## 1. 数据层

- [ ] 1.1 `src/data/types.ts`：新增 `SupportSettings { wechatQrUrl?: string; alipayQrUrl?: string; note?: string }`，并给 `Session` 增加可选 `supportSeenAt`（不需要时可省）。
- [ ] 1.2 `src/data/backend.ts`：`MenuBackend` 增加 `getSupportSettings(): Promise<SupportSettings>` 与 `saveSupportSettings(input: SupportSettings): Promise<SupportSettings>`。
- [ ] 1.3 `src/data/localBackend.ts`：`Data` 增加 `settings: SupportSettings`（默认 `{}`），`restore()` 兼容老数据 `parsed.settings ?? {}`；读取不需要登录，写入调 `requireAdmin()`。
- [ ] 1.4 `src/data/localBackend.test.ts`：新增 3 条——默认返回空配置；保存后能读回；访客保存抛 `forbidden`。
- [ ] 1.5 `supabase/schema.sql`：新增 `public.support_settings`（单行，`id boolean primary key default true check (id)`、`wechat_qr text`、`alipay_qr text`、`note text`、`updated_at timestamptz`）+ `touch_updated_at` 触发器 + `support-images` 公开桶。
- [ ] 1.6 `supabase/policies.sql`：`support_settings` 开 RLS，`select` 允许 authenticated，`insert/update` 仅 `public.is_admin()`；storage 策略：`support-images` 公开读、管理员写。

## 2. 支持页（成员侧）

- [ ] 2.1 `src/app/router.ts`：新增路由 `{ name: 'support' }`，路径 `/support`。
- [ ] 2.2 新建 `src/features/SupportPage.tsx`：标题「支持创作者」+ 一句说明；两张收款码卡片（微信 / 支付宝），已配置时显示图片、未配置时显示占位说明；点击图片打开放大层（复用 `.crop-layer` 风格的遮罩，带关闭按钮与「长按识别二维码」提示）；页面底部一行小字「扫码后由微信/支付宝自行完成转账」。
- [ ] 2.3 `src/features/MePage.tsx`：非管理员显示「支持创作者」一行（`navigate('/support')`），管理员不显示。
- [ ] 2.4 `src/styles.css`：新增 `.support-grid`、`.support-card`、`.support-qr`、`.support-note`、`.support-zoom` 等样式；移动端单列、≥768 双列。

## 3. 支持设置（主理人侧）

- [ ] 3.1 `src/app/router.ts`：新增 `{ name: 'admin-support' }`，路径 `/admin/support`。
- [ ] 3.2 新建 `src/features/admin/AdminSupportPage.tsx`：两个上传位（微信 / 支付宝），复用 `ImageCropDialog`（1:1）与 `compressImage` → `uploadImage`；「移除」按钮清空对应字段；一句感谢文案输入（可选，≤40 字）；「保存」调 `saveSupportSettings`，成功 toast「支持页已更新」。
- [ ] 3.3 `src/features/admin/AdminHomePage.tsx`：新增「支持设置」入口（排在菜谱管理之后）。
- [ ] 3.4 未登录直达 `/admin/support` 时走既有守卫，落到 `/admin/login`。

## 4. 验收与取证

- [ ] 4.1 `npm run smoke`：新增 3 条——非管理员「我的」有「支持创作者」、管理员没有；点进支持页能看到两张卡片；未配置时出现占位文案。
- [ ] 4.2 主理人上传一张微信码 → 成员刷新支持页能看到同一张图（data URL 前缀断言）。
- [ ] 4.3 截图：`screenshots/support-mobile.png`（支持页）、`screenshots/support-zoom.png`（放大层）、`screenshots/admin-support-mobile.png`（设置页）。
- [ ] 4.4 `npx tsc --noEmit`、`npm test`、`npm run build` 全绿，记录体积。
- [ ] 4.5 README「功能」与「Supabase 接入」两节补充收款码配置说明与新增表/桶。
