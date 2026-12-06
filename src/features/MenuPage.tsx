import { useCallback, useEffect, useMemo, useState } from 'react';
import { useBackend, useReadOnly } from '../app/App.tsx';
import { navigate } from '../app/router.ts';
import { devFault } from '../app/debug.ts';
import { readMenu, saveMenu } from '../app/menuCache.ts';
import { rememberDish } from '../app/dishCache.ts';
import { shortTime } from '../data/date.ts';
import { formatScore } from '../data/stats.ts';
import type { Category, DishView } from '../data/types.ts';
import { DishImage, StatusBlock, useToast } from '../ui/components.tsx';
import { useDebounced, useInfiniteSentinel } from '../ui/hooks.ts';

type FeedState = 'loading' | 'ready' | 'empty' | 'error';
type SortKey = 'recommended' | 'score' | 'newest' | 'popular';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'recommended', label: '推荐' },
  { key: 'score', label: '评分最高' },
  { key: 'newest', label: '最新上架' },
  { key: 'popular', label: '最多人点' },
];

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" className="star-icon" aria-hidden="true">
      <path
        d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function DishCard({
  dish,
  onToggleFavorite,
  readOnly = false,
}: {
  dish: DishView;
  onToggleFavorite: (dish: DishView) => void;
  readOnly?: boolean;
}) {
  const rated = dish.ratingCount > 0;
  return (
    <article className="card">
      <a
        className="card-link"
        href={`#/dishes/${dish.id}`}
        onClick={(event) => {
          event.preventDefault();
          rememberDish(dish);
          navigate(`/dishes/${dish.id}`);
        }}
      >
        <figure className="card-media">
          <DishImage src={dish.imageUrl} alt={dish.name} />
          {dish.pinned ? <span className="pin">置顶</span> : null}
        </figure>
        <div className="card-body">
          <h3>{dish.name}</h3>
          <p className={`rating${rated ? '' : ' rating--empty'}`}>
            <StarIcon />
            <strong>{rated ? formatScore(dish.avgScore) : '暂无评分'}</strong>
            {rated ? <span className="rating-count">({dish.ratingCount})</span> : null}
          </p>
          <p className="card-desc">{dish.description || dish.categoryName}</p>
          <p className="card-foot">
            {dish.wishCount > 0 ? `被点 ${dish.wishCount} 次` : '还没人点过'}
            {dish.lastWishedAt ? ` · 上次 ${shortTime(dish.lastWishedAt)}` : ''}
          </p>
        </div>
      </a>
      <button
        type="button"
        className={`fav${dish.favorite ? ' is-on' : ''}`}
        disabled={readOnly}
        title={readOnly ? '只读浏览中' : undefined}
        aria-pressed={dish.favorite}
        aria-label={dish.favorite ? `取消收藏${dish.name}` : `收藏${dish.name}`}
        onClick={() => onToggleFavorite(dish)}
      >
        {dish.favorite ? '★' : '☆'}
      </button>
    </article>
  );
}

export function MenuPage() {
  const readOnly = useReadOnly();
  const backend = useBackend();
  const toast = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search.trim(), 250);
  const [sort, setSort] = useState<SortKey>('recommended');
  const [items, setItems] = useState<DishView[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [state, setState] = useState<FeedState>('loading');
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    backend
      .listCategories()
      .then((list) => {
        if (alive) setCategories(list);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [backend]);

  useEffect(() => {
    let alive = true;
    const key = `${activeCategory ?? 'all'}|${debouncedSearch}`;
    const cached = readMenu(key);
    if (cached) {
      // 回到菜单先用上一次的结果立刻铺开，再静默刷新，避免每次切 tab 都白屏等网络
      setItems(cached.items);
      setCursor(cached.next);
      setState(cached.items.length === 0 ? 'empty' : 'ready');
    } else {
      setState('loading');
      setItems([]);
      setCursor(null);
    }
    void (async () => {
      try {
        if (devFault('error')) throw new Error('调试：模拟加载失败');
        const page = await backend.listDishes({
          categoryId: activeCategory ?? undefined,
          search: debouncedSearch,
          limit: 24,
        });
        if (import.meta.env.DEV) console.debug('[menu] listDishes', page.items.length, page.next);
        if (!alive) return;
        saveMenu(key, page.items, page.next);
        setItems(page.items);
        setCursor(page.next);
        setState(devFault('empty') || page.items.length === 0 ? 'empty' : 'ready');
      } catch (error) {
        if (import.meta.env.DEV) console.debug('[menu] listDishes failed', error);
        // 有缓存时不把已有内容换成错误页，下一次刷新再修正
        if (alive && !cached) setState('error');
      }
    })();
    return () => {
      alive = false;
    };
  }, [backend, activeCategory, debouncedSearch, reloadKey]);

  const loadNext = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await backend.listDishes({
        categoryId: activeCategory ?? undefined,
        search: debouncedSearch,
        limit: 24,
        cursor,
      });
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.next);
    } catch {
      toast('加载更多失败，稍后再试', 'error');
    } finally {
      setLoadingMore(false);
    }
  }, [backend, cursor, activeCategory, debouncedSearch, loadingMore, toast]);

  const sentinelRef = useInfiniteSentinel(() => void loadNext(), Boolean(cursor) && state === 'ready');

  const toggleFavorite = async (dish: DishView) => {
    const optimistic = !dish.favorite;
    // 先点亮再发请求：等网络往返再变色，手感像卡了一下
    setItems((prev) => prev.map((item) => (item.id === dish.id ? { ...item, favorite: optimistic } : item)));
    try {
      const favorite = await backend.toggleFavorite(dish.id);
      setItems((prev) => prev.map((item) => (item.id === dish.id ? { ...item, favorite } : item)));
      toast(favorite ? `已收藏「${dish.name}」` : '已取消收藏');
    } catch (error) {
      setItems((prev) => prev.map((item) => (item.id === dish.id ? { ...item, favorite: dish.favorite } : item)));
      toast(error instanceof Error ? error.message : '操作失败', 'error');
    }
  };

  const visibleCategories = categories.filter((category) => !category.hidden);

  const sorted = useMemo(() => {
    const list = [...items];
    if (sort === 'score') return list.sort((a, b) => (b.avgScore ?? -1) - (a.avgScore ?? -1));
    if (sort === 'newest') return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (sort === 'popular') return list.sort((a, b) => b.wishCount - a.wishCount);
    return list;
  }, [items, sort]);

  return (
    <div className="page menu-page">
      <section className="menu-hero">
        <h1>今天想吃什么？</h1>
      </section>

      <div className="searchbar searchbar--icon">
        <svg viewBox="0 0 24 24" className="search-icon" aria-hidden="true">
          <circle cx="11" cy="11" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <path d="m16.2 16.2 4 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="搜索菜品"
        />
        {search ? (
          <button type="button" className="clear" onClick={() => setSearch('')} aria-label="清除搜索">
            ✕
          </button>
        ) : null}
      </div>

      <div className="chips category-chips" role="tablist" aria-label="按分类筛选">
        <button
          type="button"
          role="tab"
          aria-selected={activeCategory === null}
          className={`chip${activeCategory === null ? ' is-active' : ''}`}
          onClick={() => setActiveCategory(null)}
        >
          全部
        </button>
        {visibleCategories.map((category) => (
          <button
            key={category.id}
            type="button"
            role="tab"
            aria-selected={activeCategory === category.id}
            className={`chip${activeCategory === category.id ? ' is-active' : ''}`}
            onClick={() => setActiveCategory(category.id)}
          >
            {category.name}
          </button>
        ))}
      </div>

      <div
        className="segmented"
        role="tablist"
        aria-label="排序方式"
        style={{ ['--seg-count' as string]: String(SORTS.length) }}
      >
        <span
          className="segmented-thumb"
          aria-hidden="true"
          style={{
            width: `calc((100% - 6px) / ${SORTS.length})`,
            transform: `translateX(${SORTS.findIndex((option) => option.key === sort) * 100}%)`,
          }}
        />
        {SORTS.map((option) => (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={sort === option.key}
            className={`seg${sort === option.key ? ' is-active' : ''}`}
            onClick={() => setSort(option.key)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className={`section-head${search || activeCategory ? '' : ' section-head--plain'}`}>
        {(search || activeCategory) && (
          <h2>{search ? `搜「${search}」` : categories.find((c) => c.id === activeCategory)?.name ?? '这个分类'}</h2>
        )}
        <span className="muted small">{sorted.length} 道</span>
      </div>

      <StatusBlock
        state={state}
        emptyText={search ? `没有找到「${search}」，换个词试试` : '这个分类还没有菜'}
        errorText="菜品加载失败了"
        onRetry={() => setReloadKey((key) => key + 1)}
      />

      {state === 'ready' ? (
        <div className="grid">
          {sorted.map((dish) => (
            <DishCard key={dish.id} dish={dish} onToggleFavorite={toggleFavorite} readOnly={readOnly} />
          ))}
        </div>
      ) : null}

      <div ref={sentinelRef} className="sentinel" aria-hidden="true" />
      {loadingMore ? <p className="muted center">正在端上来…</p> : null}
      {state === 'ready' && !cursor ? <p className="muted center small">没有更多了</p> : null}
    </div>
  );
}
