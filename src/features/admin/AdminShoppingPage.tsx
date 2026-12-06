import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBackend } from '../../app/App.tsx';
import { navigate } from '../../app/router.ts';
import { SHOPPING_TEXT_MAX, type ShoppingItem } from '../../data/types.ts';
import { useToast } from '../../ui/components.tsx';

export function AdminShoppingPage() {
  const backend = useBackend();
  const toast = useToast();

  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setState('loading');
    try {
      setItems(await backend.listShopping());
      setState('ready');
    } catch {
      setState('error');
    }
  }, [backend]);

  useEffect(() => {
    void load();
  }, [load]);

  const undone = useMemo(() => items.filter((item) => !item.done), [items]);
  const done = useMemo(() => items.filter((item) => item.done), [items]);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const item = await backend.addShopping(text);
      setItems((prev) => [...prev.filter((one) => !one.done), item, ...prev.filter((one) => one.done)]);
      setDraft('');
      inputRef.current?.focus();
    } catch (error) {
      toast(error instanceof Error ? error.message : '添加失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (item: ShoppingItem) => {
    try {
      await backend.updateShopping(item.id, { done: !item.done });
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : '操作失败', 'error');
    }
  };

  const remove = async (item: ShoppingItem) => {
    try {
      await backend.deleteShopping(item.id);
      setItems((prev) => prev.filter((one) => one.id !== item.id));
    } catch (error) {
      toast(error instanceof Error ? error.message : '删除失败', 'error');
    }
  };

  const commitEdit = async () => {
    if (!editing) return;
    const value = editing.value.trim();
    const target = items.find((item) => item.id === editing.id);
    setEditing(null);
    if (!target) return;
    if (!value) {
      await remove(target);
      return;
    }
    if (value === target.text) return;
    try {
      const updated = await backend.updateShopping(target.id, { text: value });
      setItems((prev) => prev.map((one) => (one.id === updated.id ? { ...one, text: updated.text } : one)));
    } catch (error) {
      toast(error instanceof Error ? error.message : '改名失败', 'error');
    }
  };

  const startEdit = (item: ShoppingItem) => setEditing({ id: item.id, value: item.text });

  return (
    <div className="page admin shopping-page">
      <header className="page-head">
        <div>
          <button type="button" className="btn btn--ghost small" onClick={() => navigate('/me')}>
            ← 返回
          </button>
          <h1>采购清单</h1>
          <p className="muted">只有你能看到。勾掉的一项会变灰、沉到最下面。</p>
        </div>
      </header>

      <form className="shop-add" onSubmit={add}>
        <input
          ref={inputRef}
          type="text"
          value={draft}
          maxLength={SHOPPING_TEXT_MAX}
          placeholder="要买什么？比如 鸡蛋"
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="btn btn--primary" disabled={!draft.trim() || busy}>
          添加
        </button>
      </form>

      {state === 'loading' ? (
        <div className="status-block">
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
        </div>
      ) : state === 'error' ? (
        <div className="status-block">
          <p>清单加载失败了</p>
          <button type="button" className="btn btn--primary" onClick={() => void load()}>
            重试
          </button>
        </div>
      ) : (
        <>
          {undone.length === 0 ? (
            <p className="muted shopping-empty">还没有要买的东西。</p>
          ) : (
            <ul className="shop-list">
              {undone.map((item) => (
                <li key={item.id} className="shop-row">
                  <button
                    type="button"
                    className="shop-check"
                    role="checkbox"
                    aria-checked="false"
                    aria-label={`完成 ${item.text}`}
                    onClick={() => void toggle(item)}
                  />
                  {editing?.id === item.id ? (
                    <input
                      className="shop-edit"
                      autoFocus
                      value={editing.value}
                      maxLength={SHOPPING_TEXT_MAX}
                      onChange={(event) => setEditing({ id: item.id, value: event.target.value })}
                      onBlur={() => void commitEdit()}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') void commitEdit();
                        if (event.key === 'Escape') setEditing(null);
                      }}
                    />
                  ) : (
                    <button type="button" className="shop-text" onClick={() => startEdit(item)}>
                      {item.text}
                    </button>
                  )}
                  <button
                    type="button"
                    className="shop-delete"
                    aria-label={`删除 ${item.text}`}
                    onClick={() => void remove(item)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}

          {done.length > 0 ? (
            <section className="shop-done">
              <h2 className="muted small">已买 · {done.length}</h2>
              <ul className="shop-list">
                {done.map((item) => (
                  <li key={item.id} className="shop-row is-done">
                    <button
                      type="button"
                      className="shop-check is-on"
                      role="checkbox"
                      aria-checked="true"
                      aria-label={`恢复 ${item.text}`}
                      onClick={() => void toggle(item)}
                    />
                    <span className="shop-text as-label">{item.text}</span>
                    <button
                      type="button"
                      className="shop-delete"
                      aria-label={`删除 ${item.text}`}
                      onClick={() => void remove(item)}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
