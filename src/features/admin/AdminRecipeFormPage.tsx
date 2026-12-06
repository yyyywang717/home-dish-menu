import { useEffect, useState } from 'react';
import { useBackend } from '../../app/App.tsx';
import { navigate } from '../../app/router.ts';
import type { Category, DishView, Ingredient, RecipeInput } from '../../data/types.ts';
import { useToast } from '../../ui/components.tsx';

interface FormState {
  title: string;
  categoryId: string;
  description: string;
  notes: string;
  dishId: string;
  ingredients: Ingredient[];
  steps: string[];
}

const EMPTY: FormState = {
  title: '',
  categoryId: '',
  description: '',
  notes: '',
  dishId: '',
  ingredients: [{ name: '', amount: '' }],
  steps: [''],
};

const move = <T,>(list: T[], from: number, to: number): T[] => {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

export function AdminRecipeFormPage({ id }: { id: string | null }) {
  const backend = useBackend();
  const toast = useToast();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [categories, setCategories] = useState<Category[]>([]);
  const [dishes, setDishes] = useState<DishView[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const [categoryList, page] = await Promise.all([
        backend.listCategories(true).catch(() => [] as Category[]),
        backend.listDishes({ limit: 200 }).catch(() => null),
      ]);
      setCategories(categoryList);
      setDishes(page?.items ?? []);

      if (!id) return;
      const recipe = await backend.getRecipe(id).catch(() => null);
      if (!recipe) {
        setError('这份菜谱不存在');
        return;
      }
      setForm({
        title: recipe.title,
        categoryId: recipe.categoryId ?? '',
        description: recipe.description,
        notes: recipe.notes,
        dishId: recipe.dishId ?? '',
        ingredients: recipe.ingredients.length > 0 ? recipe.ingredients : [{ name: '', amount: '' }],
        steps: recipe.steps.length > 0 ? recipe.steps : [''],
      });
    })();
  }, [backend, id]);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const setIngredient = (index: number, patch: Partial<Ingredient>) => {
    setForm((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  };

  const setStep = (index: number, value: string) => {
    setForm((prev) => ({ ...prev, steps: prev.steps.map((item, i) => (i === index ? value : item)) }));
  };

  const save = async () => {
    const ingredients = form.ingredients
      .map((item) => ({ name: item.name.trim(), amount: item.amount.trim() }))
      .filter((item) => item.name.length > 0);
    const steps = form.steps.map((step) => step.trim()).filter((step) => step.length > 0);

    if (!form.title.trim()) {
      setError('菜名不能空着');
      return;
    }
    if (steps.length === 0) {
      setError('至少要写一步做法');
      return;
    }

    setError(null);
    setBusy(true);
    try {
      const input: RecipeInput & { id?: string } = {
        title: form.title.trim(),
        categoryId: form.categoryId || null,
        description: form.description.trim(),
        notes: form.notes.trim(),
        dishId: form.dishId || null,
        ingredients,
        steps,
      };
      if (id) input.id = id;
      await backend.saveRecipe(input);
      toast(id ? '菜谱已保存' : '菜谱已创建');
      navigate('/admin/recipes');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!id) return;
    try {
      await backend.deleteRecipe(id);
      toast('菜谱已删除');
      navigate('/admin/recipes');
    } catch (deleteError) {
      toast(deleteError instanceof Error ? deleteError.message : '删除失败', 'error');
    }
  };

  return (
    <div className="page admin">
      <header className="page-head">
        <div>
          <button type="button" className="btn btn--ghost small" onClick={() => navigate('/admin/recipes')}>
            ← 返回
          </button>
          <h1>{id ? '编辑菜谱' : '新菜谱'}</h1>
        </div>
      </header>

      <div className="form">
        <label className="field">
          <span>菜名</span>
          <input type="text" value={form.title} onChange={(event) => setField('title', event.target.value)} maxLength={40} />
        </label>

        <div className="field-row">
          <label className="field">
            <span>分类</span>
            <select value={form.categoryId} onChange={(event) => setField('categoryId', event.target.value)}>
              <option value="">不分类</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>关联菜品（可选）</span>
            <select value={form.dishId} onChange={(event) => setField('dishId', event.target.value)}>
              <option value="">不关联</option>
              {dishes.map((dish) => (
                <option key={dish.id} value={dish.id}>
                  {dish.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span>简介</span>
          <textarea rows={2} value={form.description} onChange={(event) => setField('description', event.target.value)} maxLength={200} />
        </label>

        <section className="field">
          <span>食材</span>
          <ul className="edit-list">
            {form.ingredients.map((ingredient, index) => (
              <li key={index} className="edit-row">
                <input
                  type="text"
                  placeholder="食材名，如 鲈鱼"
                  value={ingredient.name}
                  onChange={(event) => setIngredient(index, { name: event.target.value })}
                  aria-label="食材名"
                />
                <input
                  type="text"
                  placeholder="用量，如 一条"
                  value={ingredient.amount}
                  onChange={(event) => setIngredient(index, { amount: event.target.value })}
                  aria-label="用量"
                  className="amount-input"
                />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setField('ingredients', move(form.ingredients, index, index - 1))}
                  aria-label="上移"
                  disabled={index === 0}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setField('ingredients', move(form.ingredients, index, index + 1))}
                  aria-label="下移"
                  disabled={index === form.ingredients.length - 1}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setField('ingredients', form.ingredients.filter((_, i) => i !== index))}
                  aria-label="删除这条食材"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn--ghost small" onClick={() => setField('ingredients', [...form.ingredients, { name: '', amount: '' }])}>
            + 加一样
          </button>
        </section>

        <section className="field">
          <span>做法（按顺序，自动编号）</span>
          <ol className="edit-steps">
            {form.steps.map((step, index) => (
              <li key={index} className="edit-row">
                <span className="step-no">{index + 1}</span>
                <textarea
                  rows={2}
                  value={step}
                  placeholder="这一步做什么"
                  onChange={(event) => setStep(index, event.target.value)}
                  aria-label={`第 ${index + 1} 步`}
                />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setField('steps', move(form.steps, index, index - 1))}
                  aria-label="上移"
                  disabled={index === 0}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setField('steps', move(form.steps, index, index + 1))}
                  aria-label="下移"
                  disabled={index === form.steps.length - 1}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setField('steps', form.steps.filter((_, i) => i !== index))}
                  aria-label="删除这一步"
                >
                  ×
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="btn btn--ghost small" onClick={() => setField('steps', [...form.steps, ''])}>
            + 加一步
          </button>
        </section>

        <label className="field">
          <span>备注（可选）</span>
          <textarea rows={2} value={form.notes} onChange={(event) => setField('notes', event.target.value)} maxLength={200} />
        </label>

        {error ? <p className="form-error" role="alert">{error}</p> : null}

        <div className="actions">
          <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={busy}>
            {busy ? '保存中…' : '保存'}
          </button>
          {id ? (
            <button type="button" className="btn btn--ghost" onClick={() => void remove()}>
              删除这份菜谱
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
