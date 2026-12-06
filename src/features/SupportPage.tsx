import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBackend } from '../app/App.tsx';
import { navigate } from '../app/router.ts';
import type { SupportSettings } from '../data/types.ts';
import { StatusBlock } from '../ui/components.tsx';

interface CodeCard {
  key: 'wechat' | 'alipay';
  label: string;
  hint: string;
  url?: string;
}

export function SupportPage() {
  const backend = useBackend();
  const [settings, setSettings] = useState<SupportSettings | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [zoom, setZoom] = useState<{ label: string; url: string } | null>(null);

  useEffect(() => {
    let alive = true;
    backend
      .getSupportSettings()
      .then((next) => {
        if (!alive) return;
        setSettings(next);
        setState('ready');
      })
      .catch(() => {
        if (alive) setState('error');
      });
    return () => {
      alive = false;
    };
  }, [backend]);

  useEffect(() => {
    if (!zoom) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setZoom(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoom]);

  const codes: CodeCard[] = settings
    ? [
        { key: 'wechat', label: '微信', hint: '微信扫一扫，或长按识别', url: settings.wechatQrUrl },
        { key: 'alipay', label: '支付宝', hint: '支付宝扫一扫，或长按识别', url: settings.alipayQrUrl },
      ]
    : [];

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <button type="button" className="btn btn--ghost small" onClick={() => navigate('/me')}>
            ← 返回
          </button>
          <h1>支持创作者</h1>
          <p className="muted">
            {settings?.note || '家里的菜单一直免费，觉得好用可以请我喝杯咖啡。'}
          </p>
        </div>
      </header>

      {state === 'loading' ? (
        <StatusBlock state="loading" skeletonCount={2} />
      ) : state === 'error' ? (
        <StatusBlock state="error" errorText="收款码没读出来，稍后再打开一次试试。" />
      ) : (
        <>
          <div className="support-grid">
            {codes.map((code) => (
              <section key={code.key} className="card support-card">
                <div className="support-head">
                  <strong>{code.label}</strong>
                  <span className="muted small">{code.hint}</span>
                </div>
                {code.url ? (
                  <button
                    type="button"
                    className="support-qr"
                    onClick={() => setZoom({ label: code.label, url: code.url! })}
                    aria-label={`放大${code.label}收款码`}
                  >
                    <img src={code.url} alt={`${code.label}收款码`} />
                  </button>
                ) : (
                  <div className="support-empty">
                    <span>主理人还没有放{code.label}收款码</span>
                  </div>
                )}
              </section>
            ))}
          </div>
        </>
      )}

      {zoom
        ? createPortal(
            <div
              className="support-zoom"
              role="dialog"
              aria-modal="true"
              aria-label={`${zoom.label}收款码`}
              onClick={(event) => {
                if (event.target === event.currentTarget) setZoom(null);
              }}
            >
              <div className="support-zoom-body">
                <img src={zoom.url} alt={`${zoom.label}收款码`} />
                <p>长按识别二维码，或截图后在{zoom.label}里扫一扫</p>
                <button type="button" className="btn btn--primary" onClick={() => setZoom(null)}>
                  关闭
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
