import { useCallback, useEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useBackend, useReadOnly, useSessionValue } from '../app/App.tsx';
import { navigate } from '../app/router.ts';
import { recallDish } from '../app/dishCache.ts';
import { COMMENT_MAX_LENGTH } from '../data/types.ts';
import type { Comment, DishView, Recipe } from '../data/types.ts';
import { formatScore } from '../data/stats.ts';
import { relativeTime } from '../data/date.ts';
import { DishImage, InlineConfirm, StatusBlock, Stars, useToast } from '../ui/components.tsx';

/** iOS 风格的橡皮筋：拉得越远越费劲，但永远拉不完。 */
function rubber(distance: number, dimension: number, constant = 0.55): number {
  return (1 - 1 / ((distance * constant) / dimension + 1)) * dimension;
}

/** 松手后靠速度继续走的距离（UIScrollView 的 0.998 减速系数）。 */
function project(velocity: number): number {
  const deceleration = 0.998;
  return (velocity / 1000) * deceleration / (1 - deceleration);
}

export function DishSheet({ id }: { id: string }) {
  const readOnly = useReadOnly();
  const backend = useBackend();
  const { session } = useSessionValue();
  const toast = useToast();
  const reduced = useReducedMotion();

  // 从列表点进来时先用缓存里的菜立刻铺开，网络结果回来后再校正
  const [dish, setDish] = useState<DishView | null>(() => recallDish(id));
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'empty' | 'error'>(() =>
    recallDish(id) ? 'ready' : 'loading',
  );
  const [busy, setBusy] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  // 动画进行中先关掉毛玻璃：一张大面积 backdrop-filter 的图层跟着 transform 每帧重算，
  // 手机上就是明显的掉帧；落位后再恢复玻璃质感，静态时看起来完全一样。
  const [settled, setSettled] = useState(false);
  // 内容等进场动画落位后再挂：进场那几帧不再做一次大 commit/图片解码

  const sheetRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const y = useMotionValue(typeof window === 'undefined' ? 800 : window.innerHeight);
  const viewportHeight = typeof window === 'undefined' ? 800 : window.innerHeight;
  const scrimOpacity = useTransform(y, [0, viewportHeight], [1, 0], { clamp: true });
  const drag = useRef({ active: false, startY: 0, base: 0, lastY: 0, lastT: 0, vy: 0 });
  const animation = useRef<{ stop: () => void } | null>(null);

  /** 数值动画统一入口：新动画开始前先停掉旧的，保证手势随时可接管。 */
  const runY = useCallback(
    (value: number, options: { type: 'spring'; stiffness?: number; damping?: number; mass?: number; velocity?: number; restDelta?: number }) => {
      animation.current?.stop();
      const controls = animate(y, value, options);
      animation.current = controls;
      return controls;
    },
    [y],
  );

  const close = useCallback(() => {
    navigate('/');
  }, []);

  /** 让 sheet 顶边刚好滑出屏幕所需位移：比直接挪一屏少走一段空路，尾巴更短。 */
  const exitTarget = useCallback(() => {
    const height = window.innerHeight;
    const top = sheetRef.current?.getBoundingClientRect().top ?? 0;
    const baseTop = top - y.get();
    return Math.max(height * 0.55, height - baseTop);
  }, [y]);

  const dismiss = useCallback(() => {
    if (reduced) {
      close();
      return;
    }
    setSettled(false);
    runY(exitTarget(), { type: 'spring', stiffness: 520, damping: 42, restDelta: 2 }).then(close, () => close());
  }, [close, exitTarget, reduced, runY]);

  /** 松手后统一结算：按投影距离与速度决定回弹还是关掉。 */
  const settle = useCallback(
    (velocity: number, moved = true) => {
      const height = window.innerHeight;
      const projected = y.get() + project(velocity);
      const shouldClose = moved && (projected > height * 0.4 || velocity > 950);
      if (shouldClose) {
        if (reduced) {
          close();
          return;
        }
        runY(exitTarget(), { type: 'spring', velocity, stiffness: 420, damping: 38, restDelta: 2 }).then(close, () => close());
        return;
      }
      runY(0, { type: 'spring', velocity, stiffness: 320, damping: 34, restDelta: 0.3 }).then(
        () => setSettled(true),
        () => setSettled(true),
      );
    },
    [close, exitTarget, reduced, runY, y],
  );

  const load = useCallback(async () => {
    try {
      const found = await backend.getDish(id);
      if (!found) {
        setState('empty');
        return;
      }
      setDish(found);
      setState('ready');
      const [list, recipes] = await Promise.all([
        backend.listComments(found.id),
        session.role === 'admin' ? backend.listRecipes() : Promise.resolve([]),
      ]);
      setComments(list);
      if (session.role === 'admin') {
        setRecipe(recipes.find((item) => item.dishId === found.id) ?? null);
      }
    } catch {
      setState('error');
    }
  }, [backend, id, session.role]);

  useEffect(() => {
    void load();
  }, [load]);

  // 进场：从屏幕底部弹上来，落位后再让大图从缩略图的位置长出来
  useEffect(() => {
    if (reduced) {
      y.set(0);
      setSettled(true);
      return;
    }
    const controls = runY(0, { type: 'spring', stiffness: 400, damping: 42, mass: 0.9, restDelta: 1 });
    controls.then(
      () => setSettled(true),
      () => setSettled(true),
    );
    return () => controls.stop();
  }, [reduced, runY, y]);

  // 内容区滚到顶部后继续往下拖，手势直接接管 sheet（iOS 的「从内容里拉起」体验）
  useEffect(() => {
    if (reduced) return undefined;
    const scroll = sheetRef.current?.querySelector<HTMLElement>('.sheet-scroll');
    if (!scroll) return undefined;
    let startX = 0;
    let startY = 0;
    let lastY = 0;
    let lastT = 0;
    let base = 0;
    let active = false;
    let pulling = false;
    let vy = 0;

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      animation.current?.stop();
      // 从按钮/输入框上起手不接管，避免抢掉点击和输入
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, a, input, textarea, select, [role="button"]')) {
        active = false;
        return;
      }
      startX = event.touches[0].clientX;
      startY = lastY = event.touches[0].clientY;
      lastT = performance.now();
      base = y.get();
      vy = 0;
      active = true;
      pulling = false;
    };
    const onMove = (event: TouchEvent) => {
      if (!active) return;
      const currentY = event.touches[0].clientY;
      const currentX = event.touches[0].clientX;
      if (!pulling) {
        // 横向为主的滑动交还给浏览器（可能是左右滑分类之类）
        if (Math.abs(currentY - startY) < Math.abs(currentX - startX)) return;
        // 还在往回滚（或往上滑）时不断把起点挪到当前位置，滚到顶再接管，避免位置突跳
        if (scroll.scrollTop > 0 || currentY - startY <= 0) {
          startY = currentY;
          base = y.get();
          lastY = currentY;
          lastT = performance.now();
          vy = 0;
          return;
        }
        if (currentY - startY <= 10) return;
        startY = currentY;
        base = y.get();
        pulling = true;
      }
      const delta = currentY - startY;
      event.preventDefault();
      let next = base + delta;
      if (next < 0) next = -rubber(-next, 300);
      y.set(next);
      const now = performance.now();
      const elapsed = now - lastT;
      if (elapsed > 10) {
        vy = ((currentY - lastY) / elapsed) * 1000;
        lastY = currentY;
        lastT = now;
      }
    };
    const onEnd = () => {
      if (!active) return;
      active = false;
      if (!pulling) return;
      pulling = false;
      settle(vy);
    };

    scroll.addEventListener('touchstart', onStart, { passive: true });
    scroll.addEventListener('touchmove', onMove, { passive: false });
    scroll.addEventListener('touchend', onEnd);
    scroll.addEventListener('touchcancel', onEnd);
    return () => {
      scroll.removeEventListener('touchstart', onStart);
      scroll.removeEventListener('touchmove', onMove);
      scroll.removeEventListener('touchend', onEnd);
      scroll.removeEventListener('touchcancel', onEnd);
    };
  }, [reduced, settle, y, state]);

  // 不用 body overflow 锁（iOS 上切 overflow 会触发整页重排，是打开/关闭时那一顿的来源），
  // 改成遮罩自己吃掉滚动：遮罩铺满全屏，触摸/滚轮在它上面不会传给背景。
  useEffect(() => {
    // 聚焦弹窗是为了读屏和键盘，但浏览器可能顺手把页面滚到「能看见它」的位置，
    // 所以把滚动位置先记下来再还原（这一下跳页就是用户说的「卡一下」）。
    const scrollYBefore = window.scrollY;
    sheetRef.current?.focus({ preventScroll: true });
    if (window.scrollY !== scrollYBefore) window.scrollTo(0, scrollYBefore);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dismiss]);

  useEffect(() => {
    const scrim = scrimRef.current;
    if (!scrim) return undefined;
    const block = (event: Event) => event.preventDefault();
    scrim.addEventListener('touchmove', block, { passive: false });
    scrim.addEventListener('wheel', block, { passive: false });
    return () => {
      scrim.removeEventListener('touchmove', block);
      scrim.removeEventListener('wheel', block);
    };
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    setSettled(false);
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    animation.current?.stop();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = {
      active: true,
      startY: event.clientY,
      base: y.get(),
      lastY: event.clientY,
      lastT: performance.now(),
      vy: 0,
    };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state.active) return;
    const delta = event.clientY - state.startY;
    let next = state.base + delta;
    if (next < 0) next = -rubber(-next, 300);
    y.set(next);
    const now = performance.now();
    const elapsed = now - state.lastT;
    if (elapsed > 10) {
      state.vy = ((event.clientY - state.lastY) / elapsed) * 1000;
      state.lastY = event.clientY;
      state.lastT = now;
    }
  };

  const onPointerUp = () => {
    const state = drag.current;
    if (!state.active) return;
    state.active = false;
    settle(state.vy, Math.abs(y.get() - state.base) > 2);
  };

  const toggleFavorite = async () => {
    if (!dish) return;
    try {
      const favorite = await backend.toggleFavorite(dish.id);
      setDish({ ...dish, favorite });
      toast(favorite ? '已收藏，家里人都能看到' : '已取消收藏');
    } catch (error) {
      toast(error instanceof Error ? error.message : '操作失败', 'error');
    }
  };

  const rate = async (score: number) => {
    if (!dish) return;
    try {
      await backend.rateDish(dish.id, score);
      await load();
      toast(`打了 ${score} 星`);
    } catch (error) {
      toast(error instanceof Error ? error.message : '评分失败', 'error');
    }
  };

  const submitComment = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !dish) return;
    setPosting(true);
    try {
      const comment = await backend.addComment(dish.id, text);
      setComments((prev) => [comment, ...prev]);
      setDraft('');
      toast('已发布');
    } catch (error) {
      toast(error instanceof Error ? error.message : '发布失败', 'error');
    } finally {
      setPosting(false);
    }
  };

  const removeComment = async (id: string) => {
    try {
      await backend.deleteComment(id);
      setComments((prev) => prev.filter((c) => c.id !== id));
      toast('已删除');
    } catch (error) {
      toast(error instanceof Error ? error.message : '删除失败', 'error');
    }
  };

  const wish = async () => {
    if (!dish) return;
    setBusy(true);
    try {
      await backend.createWish({ dishId: dish.id });
      await load();
      toast(`许愿成功：想吃${dish.name}`);
    } catch (error) {
      toast(error instanceof Error ? error.message : '许愿失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const body =
    state !== 'ready' || !dish ? (
      <div className="sheet-scroll">
        <StatusBlock
          state={state === 'loading' ? 'loading' : state === 'empty' ? 'empty' : 'error'}
          emptyText="这道菜已经不在菜单里了"
          errorText="这道菜加载失败"
          onRetry={() => void load()}
          skeletonCount={1}
        />
      </div>
    ) : (
      <div className="sheet-scroll">
        <div className="detail-hero" ref={heroRef}>
          <DishImage src={dish.imageUrl} alt={dish.name} tall />
          {dish.pinned ? <span className="pin">置顶</span> : null}
        </div>

        <header className="detail-head">
          <div>
            <h1>{dish.name}</h1>
            <p className="muted">{dish.categoryName}</p>
          </div>
          <div className="detail-score">
            <strong className={dish.avgScore === null ? 'is-empty' : undefined}>{formatScore(dish.avgScore)}</strong>
            <Stars value={dish.avgScore} label={`平均 ${formatScore(dish.avgScore)}`} />
          </div>
        </header>

        <p className="detail-desc">{dish.description || '还没写介绍。'}</p>

        <div className="actions">
          <button
            type="button"
            className={`btn btn--ghost${dish.favorite ? ' is-on' : ''}`}
            onClick={() => void toggleFavorite()}
            disabled={readOnly}
          >
            {dish.favorite ? '★ 已收藏' : '☆ 收藏'}
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void wish()} disabled={busy || readOnly}>
            我想吃
          </button>
        </div>

        <section className="rate-block" aria-label="给这道菜打分">
          <div>
            <h2>我的评分</h2>
            <p className="muted small">{dish.myScore ? `你打了 ${dish.myScore} 星，可以改` : '还没打过分'}</p>
          </div>
          <Stars value={dish.myScore} onChange={(score) => void rate(score)} label="我的评分" disabled={readOnly} />
        </section>

        <section className="comments" aria-label="大家的评价">
          <div className="comments-head">
            <h2>大家怎么说</h2>
            <span className="muted small">共 {comments.length} 条</span>
          </div>

          <form className="comment-form" onSubmit={(event) => void submitComment(event)}>
            <textarea
              className="comment-input"
              value={draft}
              maxLength={COMMENT_MAX_LENGTH}
              rows={2}
              placeholder="说说这道菜：太咸了、下次少放辣…"
              aria-label="写一条评论"
              onChange={(event) => setDraft(event.target.value.slice(0, COMMENT_MAX_LENGTH))}
            />
            <div className="comment-form-foot">
              <span className={draft.length >= COMMENT_MAX_LENGTH - 10 ? 'comment-count is-warn' : 'comment-count'}>
                {draft.length}/{COMMENT_MAX_LENGTH}
              </span>
              <button type="submit" className="btn btn--primary btn--sm" disabled={posting || !draft.trim()}>
                {posting ? '发布中…' : '发布'}
              </button>
            </div>
          </form>

          {comments.length > 0 ? (
            <ul className="comment-list">
              {comments.map((comment) => (
                <li key={comment.id} className="comment">
                  <div className="comment-meta">
                    <b>{comment.nickname}</b>
                    <span>{relativeTime(comment.createdAt)}</span>
                    {comment.userId === session.userId || session.role === 'admin' ? (
                      <InlineConfirm
                        label="删除"
                        question="删掉这条评论？"
                        onConfirm={() => void removeComment(comment.id)}
                      />
                    ) : null}
                  </div>
                  <p>{comment.body}</p>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        {session.role === 'admin' ? (
          <section className="admin-inline">
            <h2>管理员</h2>
            <div className="actions">
              <button type="button" className="btn btn--ghost" onClick={() => navigate(`/admin/dishes/${dish.id}`)}>
                编辑这道菜
              </button>
              {recipe ? (
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => navigate(`/admin/recipes/${recipe.id}`)}
                >
                  查看菜谱
                </button>
              ) : (
                <button type="button" className="btn btn--ghost" onClick={() => navigate('/admin/recipes/new')}>
                  写一份菜谱
                </button>
              )}
            </div>
          </section>
        ) : null}
      </div>
    );

  return (
    <div className="sheet-layer">
      <motion.div
        ref={scrimRef}
        className="sheet-scrim"
        style={{ opacity: scrimOpacity }}
        onClick={dismiss}
      />
      <div className="sheet-frame">
        <motion.section
          ref={sheetRef}
          className={`sheet${settled ? '' : ' is-moving'}`}
          style={{ y }}
          role="dialog"
          aria-modal="true"
          aria-label={dish?.name ?? '菜品详情'}
          tabIndex={-1}
        >
          <div
            className="sheet-grip"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            role="presentation"
          >
            <span className="sheet-handle" aria-hidden="true" />
          </div>
          <button type="button" className="sheet-close" onClick={dismiss} aria-label="关闭">
            ✕
          </button>
          {body}
        </motion.section>
      </div>
    </div>
  );
}
