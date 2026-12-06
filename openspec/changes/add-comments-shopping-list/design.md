# Design

## 上下文

现有数据流：`MenuBackend` 接口 + `LocalBackend`（localStorage，演示模式）与将来的 `supabaseBackend`；访客用匿名登录，管理员用邮箱登录，权限最终由 Supabase RLS 兜底。菜品详情是底部 sheet（`src/features/DishSheet.tsx`），管理端在 `src/features/admin/`。

## D0：iPhone 优先的交互基线

用户与家人的操作设备全是 iPhone，因此新增界面**先按 iPhone 设计**，桌面只是「更大的同一套」：

- **触控目标**：所有可点区域至少 44×44pt；行内图标按钮用透明外扩热区，而不是画大图标。
- **单手可达**：主操作（添加、提交）放在底部或顶栏右侧；删除、拖动等次要动作用左滑/长按之外的显式按钮，避免与滚动冲突。
- **安全区**：底部输入栏与列表底部留 `env(safe-area-inset-bottom)`；顶部不压刘海。
- **输入**：`font-size` 不小于 16px（iOS 聚焦不放大页面）；`enterkeyhint` 与 `inputmode` 按用途设置；`-webkit-tap-highlight-color: transparent` 去灰块。
- **滚动**：用系统惯性滚动（`-webkit-overflow-scrolling: touch`），不做自绘回弹；`overscroll-behavior` 只用来避免双弹。
- **系统偏好**：跟随 `prefers-color-scheme`、`prefers-reduced-motion`、`prefers-reduced-transparency`，不提供独立主题开关。
- **弹层**：继续用底部 sheet（圆角 22、抓手、下滑关闭、背景压暗），与 iOS 原生弹层一致。
- **桌面**：鼠标 hover 才加位移反馈，触屏不加；布局在 ≥1024 时用侧栏与多列，但信息密度不提高。
- **验证**：固定用 390×844 与 430×932 两个 iPhone 视口截图，不看桌面截图下结论。

## D1：评论是扁平事件，不可编辑，只能删除

- 结构：`dish_comments(id, dish_id, user_id, body, created_at)`，无回复、无点赞、无编辑。
- 理由：一句话评论的价值在「当下的真实感受」；允许编辑会改写历史，删了重发更可信。不做楼中楼，避免为一句话引入线程 UI。
- 限制：`body` 去首尾空白后 1–120 字；按 `created_at` 倒序；sheet 内显示全部评论，标题旁显示「共 N 条」；不限制每人条数。
- 展示：昵称（匿名访客有自动昵称）+ 相对时间（复用 `relativeTime`）+ 正文；本人的评论有删除入口，二次确认；管理员对任意评论都有删除入口。

## D2：采购清单是管理员私人物品

- 用户明确「仅我可见可用」：`shopping_items` 的 RLS 全部走 `is_admin()`，访客连行数都探测不到；前端也不渲染入口。
- 单张共享清单，不做多人分工勾选（另一个需求，留到以后）。

## D3：勾选即沉降，但手动排序优先

- 字段：`shopping_items(id, text, done, sort, created_at, updated_at)`，按 `sort` 升序。
- 打勾：把该项 `sort` 改到已完成区末尾，并保留它在已完成区内的相对顺序；取消勾选：回到未完成区最上面。
- 拖动：允许拖到任意位置（含已完成区），松手立即写回 `sort`；再次打勾才会重新沉降。
- 理由：备忘录的心智模型是「买完的沉下去」，但用户也想固定顺序，所以自动沉降只在状态变化时发生。

## D4：拖动用指针手柄，另配上下移动按钮

- 手柄 `pointerdown` 起算，`pointermove` 实时换位（FLIP 动画 160ms），`pointerup` 提交 `reorder`；`Escape` 取消。
- 每行保留「上移 / 下移」按钮（可键盘操作、读屏可发现），两者共用同一套 sort 写回逻辑。
- 理由：纯拖拽对键盘用户不可用；纯按钮又太慢。

## D5：评论不默认加载全部

- sheet 打开取全部评论（单菜评论量级很小，一次取回即可）；等单菜评论到几百条再改成分页，届时再加「加载更多」。

## D6：本地演示模式全功能可用

- `localBackend` 用 localStorage 持久化两组新数据；评论按 userId 记录，采购清单只允许管理员读写；`node --test` 覆盖长度边界、越权删除、沉降与排序。

## 风险

- **RLS 写错会泄露采购清单**：策略必须 `using (is_admin()) with check (is_admin())`，`is_admin()` 为 `SECURITY DEFINER`；用匿名与管理员两个客户端各测一次。
- **拖动与滚动冲突**：只在手柄上启动拖动，`touch-action: none`，页面滚动不受影响。
- **昵称可能为空**：匿名昵称由后端生成，前端兜底显示「家人」。
