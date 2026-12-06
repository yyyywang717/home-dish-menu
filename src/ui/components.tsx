import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

type ToastKind = 'ok' | 'error';

interface ToastState {
  id: number;
  message: string;
  kind: ToastKind;
}

const ToastContext = createContext<((message: string, kind?: ToastKind) => void) | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<number>(0);

  const show = useCallback((message: string, kind: ToastKind = 'ok') => {
    setToast({ id: Date.now(), message, kind });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <div className={`toast toast--${toast.kind}`} role="status" key={toast.id}>
          {toast.message}
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): (message: string, kind?: ToastKind) => void {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast 必须在 ToastProvider 里使用');
  return show;
}

export function DishImage({
  src,
  alt,
  tall = false,
  className: extra = '',
}: {
  src?: string | undefined;
  alt: string;
  tall?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const className = `dish-image${tall ? ' is-tall' : ''}${loaded ? ' is-loaded' : ''}${extra ? ` ${extra}` : ''}`;
  if (!src || failed) {
    return (
      <div className={`${className} dish-image--placeholder`} aria-label={alt} role="img">
        <span aria-hidden="true">{alt.slice(0, 1)}</span>
      </div>
    );
  }
  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading="lazy"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
    />
  );
}

export function Stars({
  value,
  onChange,
  label,
  disabled = false,
}: {
  value: number | null;
  onChange?: (score: number) => void;
  label?: string;
  disabled?: boolean;
}) {
  const filled = value ?? 0;
  if (onChange) {
    return (
      <div className="stars is-interactive" role="radiogroup" aria-label={label ?? '我的评分'}>
        {[1, 2, 3, 4, 5].map((score) => (
          <button
            key={score}
            type="button"
            disabled={disabled}
            role="radio"
            aria-checked={filled === score}
            aria-label={`${score} 星`}
            className={`star${score <= filled ? ' is-on' : ''}`}
            onClick={() => onChange(score)}
          >
            ★
          </button>
        ))}
      </div>
    );
  }
  return (
    <span className="stars" role="img" aria-label={label ?? `平均 ${value ?? 0} 星`}>
      {[1, 2, 3, 4, 5].map((score) => (
        <span key={score} className={`star${score <= filled ? ' is-on' : ''}`} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}

export function StatusBlock({
  state,
  emptyText = '这里还什么都没有',
  errorText = '加载失败了',
  onRetry,
  skeletonCount = 6,
}: {
  state: 'loading' | 'empty' | 'error' | 'ready';
  emptyText?: string;
  errorText?: string;
  onRetry?: () => void;
  skeletonCount?: number;
}) {
  if (state === 'ready') return null;
  if (state === 'loading') {
    return (
      <div className="grid" aria-busy="true" aria-label="正在加载">
        {Array.from({ length: skeletonCount }, (_, index) => (
          <div className="card skeleton" key={index}>
            <div className="skeleton-block" />
            <div className="skeleton-line" />
            <div className="skeleton-line is-short" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="status-block">
      <p>{state === 'error' ? errorText : emptyText}</p>
      {state === 'error' && onRetry ? (
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          重新加载
        </button>
      ) : null}
    </div>
  );
}

export function InlineConfirm({
  label,
  question,
  onConfirm,
}: {
  label: string;
  question: string;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="btn btn--ghost btn--danger" onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <span className="inline-confirm">
      <span>{question}</span>
      <button
        type="button"
        className="btn btn--danger"
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        确定
      </button>
      <button type="button" className="btn btn--ghost" onClick={() => setAsking(false)}>
        取消
      </button>
    </span>
  );
}
