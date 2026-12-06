import { useEffect, useState, type ChangeEvent } from 'react';
import { useBackend } from '../../app/App.tsx';
import { navigate } from '../../app/router.ts';
import type { SupportSettings } from '../../data/types.ts';
import { ImageCropDialog } from '../../ui/ImageCropDialog.tsx';
import { StatusBlock, useToast } from '../../ui/components.tsx';

type Slot = 'wechatQrUrl' | 'alipayQrUrl';

const SLOTS: { key: Slot; label: string }[] = [
  { key: 'wechatQrUrl', label: '微信收款码' },
  { key: 'alipayQrUrl', label: '支付宝收款码' },
];

export function AdminSupportPage() {
  const backend = useBackend();
  const toast = useToast();
  const [form, setForm] = useState<SupportSettings>({});
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [pending, setPending] = useState<{ file: File; slot: Slot } | null>(null);
  const [uploading, setUploading] = useState<Slot | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    backend
      .getSupportSettings()
      .then((next) => {
        if (!alive) return;
        setForm(next);
        setState('ready');
      })
      .catch(() => {
        if (alive) setState('error');
      });
    return () => {
      alive = false;
    };
  }, [backend]);

  const pick = (slot: Slot) => (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast('只支持 JPG、PNG、WebP 图片', 'error');
      return;
    }
    setPending({ file, slot });
  };

  const applyCropped = async (blob: Blob) => {
    const slot = pending?.slot;
    setPending(null);
    if (!slot) return;
    setUploading(slot);
    try {
      const url = await backend.uploadImage(blob);
      setForm((prev) => ({ ...prev, [slot]: url }));
      toast('收款码已换上，记得保存');
    } catch (error) {
      toast(error instanceof Error ? error.message : '上传失败', 'error');
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const next = await backend.saveSupportSettings(form);
      setForm(next);
      toast('支持页已更新');
    } catch (error) {
      toast(error instanceof Error ? error.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <button type="button" className="btn btn--ghost small" onClick={() => navigate('/admin')}>
            ← 返回
          </button>
          <h1>支持设置</h1>
          <p className="muted">换收款码不用改代码：传新图、保存，成员那边刷新就能看到。</p>
        </div>
      </header>

      {state === 'loading' ? (
        <StatusBlock state="loading" skeletonCount={2} />
      ) : state === 'error' ? (
        <StatusBlock state="error" errorText="设置没读出来，刷新再试。" />
      ) : (
        <>
          <div className="support-admin">
            {SLOTS.map(({ key, label }) => (
              <section key={key} className="card support-admin-card">
                <div className="support-admin-head">
                  <strong>{label}</strong>
                  {form[key] ? (
                    <button
                      type="button"
                      className="btn btn--ghost small"
                      onClick={() => setForm((prev) => ({ ...prev, [key]: undefined }))}
                    >
                      移除
                    </button>
                  ) : null}
                </div>
                <div className="support-admin-body">
                  <div className="support-admin-preview">
                    {form[key] ? (
                      <img src={form[key]} alt={`${label}预览`} />
                    ) : (
                      <span className="muted small">还没有</span>
                    )}
                  </div>
                  <label className="btn btn--ghost small">
                    {uploading === key ? '上传中…' : form[key] ? '换一张' : '上传图片'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={pick(key)}
                      hidden
                    />
                  </label>
                </div>
              </section>
            ))}
          </div>

          <label className="field">
            <span>感谢文案（可空，最多 40 字）</span>
            <input
              value={form.note ?? ''}
              maxLength={40}
              placeholder="家里的菜单一直免费，觉得好用可以请我喝杯咖啡。"
              onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))}
            />
          </label>

          <div className="form-actions">
            <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => navigate('/support')}>
              预览支持页
            </button>
          </div>
          <p className="muted small">
            提示：微信 / 支付宝里的「收款码」直接保存成图片上传即可，不用裁掉边框。
          </p>
        </>
      )}

      {pending ? (
        <ImageCropDialog
          file={pending.file}
          aspect={1}
          title="裁切收款码"
          onCancel={() => setPending(null)}
          onDone={(blob) => void applyCropped(blob)}
        />
      ) : null}
    </div>
  );
}
