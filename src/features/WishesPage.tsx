import { useCallback, useEffect, useState } from 'react';
import { useBackend, useReadOnly, useSessionValue } from '../app/App.tsx';
import { navigate } from '../app/router.ts';
import { shortTime } from '../data/date.ts';
import type { Wish } from '../data/types.ts';
import { InlineConfirm, StatusBlock, useToast } from '../ui/components.tsx';

type Filter = 'open' | 'done' | 'all';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'open', label: '想吃' },
  { key: 'done', label: '已完成' },
  { key: 'all', label: '全部' },
];

export const WISH_PREFILL_KEY = 'dish-form-prefill';

export function WishesPage() {
  const readOnly = useReadOnly();
  const backend = useBackend();
  const { session } = useSessionValue();
  const toast = useToast();
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [filter, setFilter] = useState<Filter>('open');
  const [text, setText] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const isAdmin = session.role === 'admin';

  const load = useCallback(async () => {
    try {
      const list = await backend.listWishes(filter);
      setWishes(list);
      setState(list.length === 0 ? 'empty' : 'ready');
    } catch {
      setState('error');
    }
  }, [backend, filter]);

  useEffect(() => {
    setState('loading');
    void load();
  }, [load]);

  const submitWish = async () => {
    const trimmed = text.trim();
    if (!trimmed) {
      toast('想吃什么，写一句吧', 'error');
      return;
    }
    setBusy(true);
    try {
      await backend.createWish({ freeText: trimmed });
      setText('');
      toast('愿望收到了');
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : '许愿失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (wish: Wish, status: 'open' | 'done') => {
    try {
      await backend.setWishStatus(wish.id, status);
      await load();
      toast(status === 'done' ? '已标记为做到' : '已改回想吃');
    } catch (error) {
      toast(error instanceof Error ? error.message : '操作失败', 'error');
    }
  };

  const remove = async (wish: Wish) => {
    try {
      await backend.deleteWish(wish.id);
      await load();
      toast('愿望已删除');
    } catch (error) {
      toast(error instanceof Error ? error.message : '删除失败', 'error');
    }
  };

  const convert = (wish: Wish) => {
    sessionStorage.setItem(
      WISH_PREFILL_KEY,
      JSON.stringify({ name: wish.dishName ?? wish.freeText ?? '', wishId: wish.id }),
    );
    navigate(`/admin/dishes/new`);
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>点菜许愿</h1>
          <p className="muted">菜单里没有的也能写；做过的会被收进菜单。</p>
        </div>
      </header>

      <div className="wish-form">
        <input
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void submitWish();
          }}
          placeholder="想吃…（比如 酸菜鱼）"
          aria-label="想吃什么"
          maxLength={60}
          disabled={readOnly}
        />
        <button type="button" className="btn btn--primary" onClick={() => void submitWish()} disabled={busy || readOnly}>
          许愿
        </button>
      </div>

      <div className="chips" role="tablist" aria-label="愿望状态筛选">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={filter === item.key}
            className={`chip${filter === item.key ? ' is-active' : ''}`}
            onClick={() => setFilter(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <StatusBlock
        state={state}
        emptyText={filter === 'open' ? '还没有想吃的，写一个吧' : '这里还没有愿望'}
        errorText="愿望单加载失败"
        onRetry={() => void load()}
        skeletonCount={3}
      />

      {state === 'ready' ? (
        <ul className="wish-list">
          {wishes.map((wish) => (
            <li key={wish.id} className="wish">
              <div className="wish-main">
                <div className="wish-title">
                  {wish.dishId ? (
                    <a href={`#/dishes/${wish.dishId}`}>{wish.dishName}</a>
                  ) : (
                    <strong>{wish.freeText}</strong>
                  )}
                  <span className="tag">{wish.dishId ? '菜单里的菜' : '菜单里还没有'}</span>
                  {wish.status === 'done' ? <span className="tag tag--done">已完成</span> : null}
                </div>
                <p className="muted small">
                  {wish.nickname} · {shortTime(wish.createdAt)}
                </p>
              </div>
              {isAdmin ? (
                <div className="wish-actions">
                  {wish.status === 'open' ? (
                    <>
                      <button type="button" className="btn btn--ghost small" onClick={() => convert(wish)}>
                        转为菜品
                      </button>
                      <button type="button" className="btn btn--ghost small" onClick={() => void setStatus(wish, 'done')}>
                        标记完成
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn btn--ghost small" onClick={() => void setStatus(wish, 'open')}>
                      改回想吃
                    </button>
                  )}
                  <InlineConfirm label="删除" question="删除这个愿望？" onConfirm={() => void remove(wish)} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
