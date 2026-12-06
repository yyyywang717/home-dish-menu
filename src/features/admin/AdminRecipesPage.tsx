import { useCallback, useEffect, useState } from 'react';
import { useBackend } from '../../app/App.tsx';
import { navigate } from '../../app/router.ts';
import { shortTime } from '../../data/date.ts';
import type { Category, Recipe } from '../../data/types.ts';
import { useDebounced } from '../../ui/hooks.ts';
import { StatusBlock } from '../../ui/components.tsx';

export function AdminRecipesPage({ readOnly = false }: { readOnly?: boolean } = {}) {
  const backend = useBackend();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<'all' | string>('all');
  const debounced = useDebounced(search, 250);
  const [state, setState] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');

  const load = useCallback(async () => {
    try {
      const [list, categoryList] = await Promise.all([
        backend.listRecipes({
          search: debounced.trim() || undefined,
          categoryId: categoryId === 'all' ? undefined : categoryId,
        }),
        backend.listCategories(true),
      ]);
      setRecipes(list);
      setCategories(categoryList);
      setState(list.length === 0 ? 'empty' : 'ready');
    } catch {
      setState('error');
    }
  }, [backend, debounced, categoryId]);

  useEffect(() => {
    setState('loading');
    void load();
  }, [load]);

  const categoryName = (id: string | null) => (id ? categories.find((item) => item.id === id)?.name ?? '未分类' : '未分类');

  return (
    <div className="page admin">
      <header className="page-head">
        <div>
          <button
            type="button"
            className="btn btn--ghost small"
            onClick={() => navigate(readOnly ? '/me' : '/admin/dishes')}
          >
            ← 返回
          </button>
          <h1>{readOnly ? '菜谱' : '菜谱管理'}</h1>
          <p className="muted">{readOnly ? '只能看，不能改。' : '只有你可见，访客看不到。'}</p>
        </div>
        {readOnly ? null : (
          <button type="button" className="btn btn--primary" onClick={() => navigate('/admin/recipes/new')}>
            + 新菜谱
          </button>
        )}
      </header>

      <input
        type="search"
        className="search"
        placeholder="搜菜名、简介或食材"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        aria-label="搜索菜谱"
      />

      <div className="chips" role="tablist" aria-label="按菜谱分类筛选">
        <button
          type="button"
          role="tab"
          aria-selected={categoryId === 'all'}
          className={`chip${categoryId === 'all' ? ' is-active' : ''}`}
          onClick={() => setCategoryId('all')}
        >
          全部
        </button>
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            role="tab"
            aria-selected={categoryId === category.id}
            className={`chip${categoryId === category.id ? ' is-active' : ''}`}
            onClick={() => setCategoryId(category.id)}
          >
            {category.name}
          </button>
        ))}
      </div>

      <StatusBlock
        state={state}
        emptyText={search.trim() || categoryId !== 'all' ? '没有匹配的菜谱' : '还没有菜谱'}
        errorText="菜谱加载失败"
        onRetry={() => void load()}
        skeletonCount={3}
      />

      {state === 'ready' ? (
        <ul className="admin-list">
          {recipes.map((recipe) => (
            <li key={recipe.id} className="admin-row">
              <div className="admin-row-main">
                <div className="admin-row-title">
                  <strong>{recipe.title}</strong>
                  <span className="tag">{categoryName(recipe.categoryId)}</span>
                  {recipe.dishId ? <span className="tag">关联菜品</span> : null}
                </div>
                <p className="muted small">
                  食材 {recipe.ingredients.length} 样 · 步骤 {recipe.steps.length} 步 · 更新 {shortTime(recipe.updatedAt)}
                </p>
              </div>
              <button
                type="button"
                className="btn btn--ghost small"
                onClick={() => navigate(`${readOnly ? '/recipes' : '/admin/recipes'}/${recipe.id}`)}
              >
                查看
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
