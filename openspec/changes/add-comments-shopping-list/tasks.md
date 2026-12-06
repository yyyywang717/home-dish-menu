# Tasks

## 1. 数据层与类型

- [ ] 1.1 `src/data/types.ts` 增加 `DishComment`、`ShoppingItem` 与输入类型（`CommentInput`、`ShoppingInput`）
- [ ] 1.2 `src/data/backend.ts` 的 `MenuBackend` 增加 `listComments(dishId, limit)`、`addComment`、`deleteComment`、`listShoppingItems`、`addShoppingItem`、`updateShoppingItem`、`deleteShoppingItem`、`reorderShoppingItems`
- [ ] 1.3 `src/data/localBackend.ts` 实现：评论 1–120 字校验与倒序、本人/管理员删除权限；采购清单的 sort 维护、勾选沉降、取消回顶、reorder 持久化；非管理员读写一律 `forbidden`
- [ ] 1.4 `src/data/localBackend.test.ts` 补单测：评论长度边界、删他人被拒、管理员可删、勾选沉底、取消回顶、reorder 持久化、访客读清单被拒
- [ ] 验证：`node --test "src/**/*.test.ts"` 全绿

## 2. 菜品评论

- [ ] 2.1 `DishSheet` 底部新增「大家怎么说」：总条数、全部评论（倒序）、空态
- [ ] 2.2 输入框 + 提交：去空白、1–120 字、提交后清空并插到列表顶部、toast「已发布」
- [ ] 2.3 删除入口：本人可见、管理员对任意评论可见；二次确认；删除后更新计数
- [ ] 2.4 iPhone 细节：输入框 16px、提交按钮 44pt 高、键盘弹起时不被遮挡
- [ ] 验证：真发一条、删一条，390×844 截图；单测覆盖长度与权限

## 3. 采购清单

- [ ] 3.1 新增 `src/features/admin/AdminShoppingPage.tsx` 与路由 `/admin/shopping`，导航入口仅管理员可见
- [ ] 3.2 顶部常驻输入 + 回车/按钮添加；空内容不新增；添加后保持聚焦、自动滚到新条目
- [ ] 3.3 行 UI：圆形勾选框、文字、拖动手柄、上移/下移、删除
- [ ] 3.4 勾选：变灰 + 删除线 + 沉到已完成区末尾；取消勾选回到未完成区顶部
- [ ] 3.5 拖动排序：手柄 pointer 事件 + FLIP 动画 160ms，`touch-action: none`，松手写回 sort
- [ ] 3.6 就地编辑：点文字进入，回车/失焦保存，Esc 取消，空内容删除
- [ ] 3.7 空态、加载骨架、错误重试；底部留 `env(safe-area-inset-bottom)`
- [ ] 验证：添加 5 条、勾 2 条看沉降、拖动交换、改字、删除、刷新后保持；iPhone 视口截图

## 4. Supabase

- [ ] 4.1 `supabase/schema.sql` 增加 `dish_comments`、`shopping_items` 两张表与索引
- [ ] 4.2 `supabase/policies.sql`：评论全员可读、本人可写、本人或管理员可删；`shopping_items` 全部 `is_admin()`（`using` 与 `with check` 都要）
- [ ] 4.3 `supabase/README.md` 补新表说明与两条验证 SQL

## 5. 收尾

- [ ] 5.1 `npm run build` 通过、`npm run smoke` 全绿（新增评论、清单两条冒烟）
- [ ] 5.2 iPhone 390×844 与 430×932 截图各一套
- [ ] 5.3 更新 `README.md` 功能清单
- [ ] 5.4 按实际进度回勾本文件复选框
