import { useCallback, useEffect, useState } from 'react';
import { useBackend } from '../../app/App.tsx';
import { navigate } from '../../app/router.ts';
import { shortTime } from '../../data/date.ts';
import { formatScore } from '../../data/stats.ts';
import type { Category, DishView } from '../../data/types.ts';
import { DishImage, InlineConfirm, StatusBlock, useToast } from '../../ui/components.tsx';

export function AdminDishesPage() {
  const backend = useBackend();
  const toast = useToast();
  const [dishes, setDishes] = useState<DishView[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');

  const load = useCallback(async () => {
    try {
      const [page, categoryList] = await Promise.all([
        backend.listDishes({ limit: 200 }),
        backend.listCategories(),
      ]);
      setDishes(page.items);
      setCategories(categoryList);
      setState(page.items.length === 0 ? 'empty' : 'ready');
    } catch {
      setState('error');
    }
  }, [backend]);

  useEffect(() => {
    void load();
  }, [load]);

  const togglePin = async (dish: DishView) => {
    try {
      await backend.saveDish({
        id: dish.id,
        name: dish.name,
        categoryId: dish.categoryId,
        description: dish.description,
        imageUrl: dish.imageUrl,
        pinned: !dish.pinned,
        sort: dish.sort,
      });
      toast(dish.pinned ? '已取消置顶' : '已置顶');
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : '操作失败', 'error');
    }
  };

  const remove = async (dish: DishView) => {
    try {
      await backend.deleteDish(dish.id);
      toast('菜品已删除');
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : '删除失败', 'error');
    }
  };

  const categoryName = (id: string) => categories.find((item) => item.id === id)?.name ?? '未分类';

  return (
    <div className="page admin">
      <header className="page-head">
        <div>
          <h1>菜品管理</h1>
          <p className="muted">共 {dishes.length} 道菜 · 勾选置顶的会排在最前</p>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => navigate('/admin/dishes/new')}>
          + 新菜品
        </button>
      </header>

      <div className="admin-links">
        <button type="button" onClick={() => navigate('/admin/categories')}>
          分类管理
        </button>
        <button type="button" onClick={() => navigate('/admin/recipes')}>
          菜谱管理
        </button>
      </div>

      <StatusBlock
        state={state}
        emptyText="还没有菜品，先加一道吧"
        errorText="菜品加载失败"
        onRetry={() => void load()}
        skeletonCount={3}
      />

      {state === 'ready' ? (
        <ul className="admin-list">
          {dishes.map((dish) => (
            <li key={dish.id} className="admin-row">
              <DishImage src={dish.imageUrl} alt={dish.name} className="admin-thumb" />
              <div className="admin-row-main">
                <div className="admin-row-title">
                  {dish.pinned ? <span className="tag tag--pin">置顶</span> : null}
                  <strong>{dish.name}</strong>
                </div>
                <p className="muted small">
                  {categoryName(dish.categoryId)} · {formatScore(dish.avgScore)} · 排序 {dish.sort} ·{' '}
                  {shortTime(dish.updatedAt)}
                </p>
              </div>
              <div className="admin-row-actions">
                <button type="button" className="btn btn--ghost small" onClick={() => void togglePin(dish)}>
                  {dish.pinned ? '取消置顶' : '置顶'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost small"
                  onClick={() => navigate(`/admin/dishes/${dish.id}`)}
                >
                  编辑
                </button>
                <InlineConfirm label="删除" question={`删除「${dish.name}」？相关收藏和评价也会一起删掉。`} onConfirm={() => void remove(dish)} />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
