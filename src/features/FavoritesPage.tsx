import { useCallback, useEffect, useState } from 'react';
import { useBackend } from '../app/App.tsx';
import type { DishView } from '../data/types.ts';
import { StatusBlock, useToast } from '../ui/components.tsx';
import { DishCard } from './MenuPage.tsx';

export function FavoritesPage() {
  const backend = useBackend();
  const toast = useToast();
  const [items, setItems] = useState<DishView[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');

  const load = useCallback(async () => {
    try {
      const list = await backend.listFavorites();
      setItems(list);
      setState(list.length === 0 ? 'empty' : 'ready');
    } catch {
      setState('error');
    }
  }, [backend]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleFavorite = async (dish: DishView) => {
    try {
      await backend.toggleFavorite(dish.id);
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== dish.id);
        if (next.length === 0) setState('empty');
        return next;
      });
      toast('已取消收藏');
    } catch (error) {
      toast(error instanceof Error ? error.message : '操作失败', 'error');
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>我的收藏</h1>
          <p className="muted">顺手存下来的，多半是想吃的。</p>
        </div>
        <span className="count">{items.length} 道</span>
      </header>

      <StatusBlock
        state={state}
        emptyText="还没有收藏，先去菜单里挑一道"
        errorText="收藏加载失败"
        onRetry={() => void load()}
      />

      {state === 'ready' ? (
        <div className="grid">
          {items.map((dish) => (
            <DishCard key={dish.id} dish={dish} onToggleFavorite={toggleFavorite} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
