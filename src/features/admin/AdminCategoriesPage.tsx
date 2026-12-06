import { useCallback, useEffect, useState } from 'react';
import { useBackend } from '../../app/App.tsx';
import { navigate } from '../../app/router.ts';
import type { Category } from '../../data/types.ts';
import { StatusBlock, useToast } from '../../ui/components.tsx';

interface Row {
  id?: string;
  name: string;
  sort: string;
  hidden: boolean;
}

const EMPTY_ROW: Row = { name: '', sort: '0', hidden: false };

export function AdminCategoriesPage() {
  const backend = useBackend();
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');
  const [fresh, setFresh] = useState<Row>(EMPTY_ROW);

  const load = useCallback(async () => {
    try {
      const list = await backend.listCategories(true);
      setRows(
        list.map((category: Category) => ({
          id: category.id,
          name: category.name,
          sort: String(category.sort),
          hidden: category.hidden,
        })),
      );
      setState(list.length === 0 ? 'empty' : 'ready');
    } catch {
      setState('error');
    }
  }, [backend]);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = (index: number, next: Partial<Row>) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...next } : row)));
  };

  const save = async (row: Row) => {
    if (!row.name.trim()) {
      toast('分类名不能空着', 'error');
      return;
    }
    try {
      await backend.saveCategory({
        id: row.id,
        name: row.name.trim(),
        sort: Number(row.sort) || 0,
        hidden: row.hidden,
      });
      toast('已保存');
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : '保存失败', 'error');
    }
  };

  const create = async () => {
    if (!fresh.name.trim()) {
      toast('先写个分类名', 'error');
      return;
    }
    try {
      await backend.saveCategory({
        name: fresh.name.trim(),
        sort: Number(fresh.sort) || 0,
        hidden: fresh.hidden,
      });
      setFresh(EMPTY_ROW);
      toast('分类已添加');
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : '添加失败', 'error');
    }
  };

  return (
    <div className="page admin">
      <header className="page-head">
        <div>
          <button type="button" className="btn btn--ghost small" onClick={() => navigate('/admin')}>
            ← 返回
          </button>
          <h1>分类管理</h1>
          <p className="muted">排序小的在前；隐藏的分类不会出现在访客的分类栏。</p>
        </div>
      </header>

      <StatusBlock state={state} emptyText="还没有分类" errorText="分类加载失败" onRetry={() => void load()} />

      {state === 'ready' ? (
        <ul className="admin-list">
          {rows.map((row, index) => (
            <li key={row.id ?? `new-${index}`} className="admin-row category-row">
              <input
                type="text"
                value={row.name}
                onChange={(event) => patch(index, { name: event.target.value })}
                aria-label="分类名"
              />
              <input
                type="number"
                value={row.sort}
                onChange={(event) => patch(index, { sort: event.target.value })}
                aria-label="排序"
                className="sort-input"
              />
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={row.hidden}
                  onChange={(event) => patch(index, { hidden: event.target.checked })}
                />
                <span>隐藏</span>
              </label>
              <button type="button" className="btn btn--ghost small" onClick={() => void save(row)}>
                保存
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <section className="card">
        <h2>添加分类</h2>
        <div className="inline-form">
          <input
            type="text"
            placeholder="分类名，比如 甜品"
            value={fresh.name}
            onChange={(event) => setFresh((prev) => ({ ...prev, name: event.target.value }))}
          />
          <input
            type="number"
            value={fresh.sort}
            onChange={(event) => setFresh((prev) => ({ ...prev, sort: event.target.value }))}
            aria-label="排序"
            className="sort-input"
          />
          <button type="button" className="btn btn--primary" onClick={() => void create()}>
            添加
          </button>
        </div>
      </section>
    </div>
  );
}
