# Proposal

## Why

这个菜单是给家人朋友用的，已经有人在问「怎么请你喝杯奶茶」。现在没有任何打赏入口，主理人也没法把自己的收款码放到页面上；而网页端又不允许直接拉起微信/支付宝转账，个人身份也申请不到商户号，所以只能用「收款二维码 + 长按识别」这条现实可行的路。

## What Changes

- 「我的」页面新增一行「支持创作者」，点开进入支持页。
- 支持页展示主理人的**微信收款码**与**支付宝收款码**，点击放大、长按识别；未配置时显示占位说明。
- 管理首页新增「支持设置」：主理人上传/替换/移除两张收款码（复用现有裁切与上传流程），并可写一句感谢文案。
- 数据层新增「应用设置」读取与保存能力；本地模式存 `localStorage`，Supabase 模式存 `support_settings` 表 + Storage 桶。
- 管理员本人不显示「支持创作者」入口（不需要给自己打赏）。

## Capabilities

### New Capabilities

- `support-tips`: 成员侧的支持创作者入口与支持页展示；主理人侧收款码的配置、替换与移除；未配置时的降级展示。

### Modified Capabilities

（无）

## Impact

- 代码：`src/features/MePage.tsx`、新增支持页与设置页、`src/app/router.ts`、`src/app/App.tsx`、`src/data/{types,backend,localBackend,seed}.ts`、`src/styles.css`。
- 数据：本地 `localStorage` 的 `dish-menu:v1` 增加 `settings` 字段；Supabase 新增 `public.support_settings`（单行）、`storage` 桶 `support-images`（公开读、仅管理员写）与 RLS 策略。
- 兼容：老数据没有 `settings` 时按「未配置」处理，不迁移、不丢数据。
- 不涉及：真实在线支付、订单、金额校验——收款发生在微信/支付宝 App 内，本站只负责展示二维码。
