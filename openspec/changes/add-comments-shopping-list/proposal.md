# Proposal

## Why

现在的菜品详情只有 1–5 星评分，说不出「太咸了」「下次少放辣」——评分高不代表合口味，评分低也说不出为什么。家人打开同一道菜时，缺一个能留下具体感受的地方。

采购是另一件每天都要做的事：现在要另开备忘录，买完还得手动删。用户希望它就在这个站里，只属于管理员自己，操作越省事越好，手感越接近苹果备忘录越好。

## What Changes

- **菜品评论（一句话评论）**：每道菜的详情弹窗底部新增「大家怎么说」。任何登录者都能写一句（≤120 字），显示昵称与相对时间；本人可删自己的，管理员可删任何一条。评分与评论并存，不互相替代。
- **采购清单（管理员专属，备忘录模式）**：新增管理端「采购」页。顶部常驻输入框，回车即加；点左侧圆圈打勾 → 文字变灰加删除线并沉到列表底部；每行有拖动手柄可自由排序（另配上下移动按钮作为键盘/无障碍兜底）；点文字就地编辑；右侧删除。仅管理员可见可用，访客读不到也写不了。
- **交互与视觉以 iPhone 为主**：所有新增界面先按 iPhone（390pt 宽、安全区、单手可达、44pt 触控目标、iOS 原生列表与弹层习惯）设计，再向下兼容桌面鼠标操作。
- **数据层**：`MenuBackend` 增加评论、采购清单两组方法；`localBackend` 先落地，`supabaseBackend` 与 Supabase 表/策略随行。

## Capabilities

### New Capabilities

- `dish-comments`：菜品一句话评论的输入、展示、删除与可见性规则。
- `shopping-list`：管理员专属采购清单的增删改、勾选完成、沉降与自由排序。

### Modified Capabilities

（无。两者都是新增行为，不改动已有 `dish-catalog` / `guest-interactions` / `wishlist` / `menu-admin` 的规则。）

## Impact

- **新增页面/路由**：`/admin/shopping`（采购清单）。
- **改动文件**：`src/features/DishSheet.tsx`（评论区）、`src/features/admin/`（新增采购页）、`src/app/{router,App}.tsx`（路由与导航）、`src/data/{types,backend,localBackend}.ts`、`src/styles.css`。
- **数据库**：新增 `dish_comments`、`shopping_items` 两张表与行级策略；`shopping_items` 对非管理员完全不可读。
- **无破坏性变更**：不涉及价格，不改动现有表结构。
- **暂不做**：吃过记录 / 饮食日记（用户明确本期不需要），评论的独立列表页与分页。
