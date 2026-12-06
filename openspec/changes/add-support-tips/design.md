# Design

## Context

- 现有数据层是 `MenuBackend` 接口 + `LocalBackend`（`localStorage` 的 `dish-menu:v1`）+ `createBackend()` 工厂；Supabase 实现尚未接。
- 已有一套图片处理链路：`compressImage()`（Blob 入参）→ `backend.uploadImage()` → 返回 URL（本地是 data URL），管理端菜品图片已经接了 `ImageCropDialog` 裁切。
- 路由是 hash 路由 + `route-view` 过渡；「我的」页是 `MePage`，主理人管理入口在 `AdminHomePage`。

## Goals / Non-Goals

**Goals:**
- 主理人能自助更换收款码，不需要改代码、不需要重新部署。
- 支持页在 iOS 上可长按识别（这是个人收款码唯一可行的落地方式）。
- 未配置时优雅降级，任何情况下不出现破图。
- 数据模型与 Supabase 侧一次设计到位，后续接后端不用再改 UI。

**Non-Goals:**
- 不做在线支付、订单、金额校验、分成结算。
- 不做收款统计（无法验证到账）。
- 不做多主理人 / 多收款账户。

## Decisions

### D1：用「收款码图片」而不是支付 SDK
个人身份申请不到微信支付/支付宝商户号（需营业执照、备案域名、企业资质），网页也无法直接唤起 App 转账。收款码方案零资质、零费率、当天可用。代价是到账无法自动确认，需要主理人自己看微信/支付宝通知。

### D2：收款码由主理人在「支持设置」里上传，而不是写死在代码里
避免每次换码都要改仓库、重新构建部署；也方便家庭成员各自换自己的码。上传复用现有 `compressImage` + `uploadImage` + `ImageCropDialog`（1:1 裁切），与菜品图片同一条链路。

### D3：数据模型用「单行设置表」而不是 KV 表
Supabase 建 `support_settings`，固定单行（`id boolean primary key default true check (id)`），字段 `wechat_qr`、`alipay_qr`、`note`、`updated_at`。理由：只有一组配置，KV 表要额外处理「键不存在」，单行表用 `on conflict (id) do update` 一次搞定，读也简单。本地模式对应 `data.settings: SupportSettings`，缺省即「未配置」。

### D4：支持页做成独立路由 `/support`，不做成弹层
内容是要长按识别的大图，弹层里长按容易触发拖拽/关闭手势冲突；独立页面滚动、缩放、返回都更稳，也方便以后加「关于」等静态内容。页面沿用现有 `.page`/`.card` 样式，不引入新组件库。

### D5：管理员不显示入口
主理人是收钱的人，显示「支持创作者」只会造成困惑；用 `session.role === 'admin'` 隐藏。若以后有多个管理员，再按「展示者」配置。

### D6：二维码存 Storage 公开桶
二维码本身是公开信息（本来就是给所有人扫的），放公开桶省掉签名 URL 的复杂度；桶 `support-images` 只允许管理员写入，读公开。菜品图沿用 `dish-images`。

## Risks / Trade-offs

- **无法验证到账**：页面上不能显示「已支持」，只能靠主理人自己看通知。接受。
- **微信内长按识别可能被拦截**：部分场景（如企业微信、部分 Android 浏览器）长按识别不生效；页面会同时给出「保存图片后用微信扫一扫」的兜底文案。
- **二维码被替换成任意图**：只有管理员能写，风险可控；同时限制 5MB 与图片类型。
- **个人收款码有风控**：短时间高频收款可能触发限制，本场景（家人朋友）概率很低。
