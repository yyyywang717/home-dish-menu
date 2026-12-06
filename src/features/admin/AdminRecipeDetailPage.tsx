import { useCallback, useEffect, useState } from 'react';
import { useBackend } from '../../app/App.tsx';
import { navigate } from '../../app/router.ts';
import { shortTime } from '../../data/date.ts';
import type { Category, Recipe } from '../../data/types.ts';
import { InlineConfirm, StatusBlock, useToast } from '../../ui/components.tsx';

export function AdminRecipeDetailPage({ id, readOnly = false }: { id: string | null; readOnly?: boolean }) {
  const backend = useBackend();
  const toast = useToast();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [dishName, setDishName] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');

  const load = useCallback(async () => {
    if (!id) {
      setState('empty');
      return;
    }
    try {
      const [found, categoryList] = await Promise.all([backend.getRecipe(id), backend.listCategories(true)]);
      setRecipe(found);
      setCategories(categoryList);
      if (found?.dishId) {
        const dish = await backend.getDish(found.dishId).catch(() => null);
        setDishName(dish?.name ?? null);
      }
      setState(found ? 'ready' : 'empty');
    } catch {
      setState('error');
    }
  }, [backend, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async () => {
    if (!recipe) return;
    try {
      await backend.deleteRecipe(recipe.id);
      toast('菜谱已删除');
      navigate('/admin/recipes');
    } catch (error) {
      toast(error instanceof Error ? error.message : '删除失败', 'error');
    }
  };

  const categoryName = recipe?.categoryId
    ? categories.find((item) => item.id === recipe.categoryId)?.name ?? '未分类'
    : '未分类';

  return (
    <div className="page admin">
      <header className="page-head">
        <div>
          <button
            type="button"
            className="btn btn--ghost small"
            onClick={() => navigate(readOnly ? '/recipes' : '/admin/recipes')}
          >
            ← 返回
          </button>
          <h1>{recipe?.title ?? '菜谱'}</h1>
          {recipe ? (
            <p className="muted small">
              {categoryName} · 更新 {shortTime(recipe.updatedAt)}
              {dishName ? ` · 已关联「${dishName}」` : ''}
            </p>
          ) : null}
        </div>
        {recipe && !readOnly ? (
          <div className="actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => navigate(`/admin/recipes/${recipe.id}/edit`)}
            >
              编辑
            </button>
            <InlineConfirm label="删除" question="删除这份菜谱？关联的菜品不会被删。" onConfirm={() => void remove()} />
          </div>
        ) : null}
      </header>

      <StatusBlock state={state} emptyText="这份菜谱不存在" errorText="菜谱加载失败" onRetry={() => void load()} />

      {state === 'ready' && recipe ? (
        <article className="recipe-detail">
          {recipe.description ? <p className="recipe-desc">{recipe.description}</p> : null}

          <section>
            <h2>食材</h2>
            <ul className="ingredient-list">
              {recipe.ingredients.map((ingredient, index) => (
                <li key={`${ingredient.name}-${index}`}>
                  <span>{ingredient.name}</span>
                  <span className="muted">{ingredient.amount}</span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2>做法</h2>
            <ol className="step-list">
              {recipe.steps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </section>

          {recipe.notes ? (
            <section>
              <h2>备注</h2>
              <p className="muted">{recipe.notes}</p>
            </section>
          ) : null}
        </article>
      ) : null}
    </div>
  );
}
