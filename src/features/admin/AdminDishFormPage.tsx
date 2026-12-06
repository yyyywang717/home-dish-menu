import { useEffect, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useBackend } from '../../app/App.tsx';
import { navigate } from '../../app/router.ts';
import type { Category, DishInput } from '../../data/types.ts';
import { DishImage, InlineConfirm, useToast } from '../../ui/components.tsx';
import { ImageCropDialog } from '../../ui/ImageCropDialog.tsx';
import { WISH_PREFILL_KEY } from '../WishesPage.tsx';

interface FormState {
  name: string;
  categoryId: string;
  description: string;
  imageUrl: string;
  pinned: boolean;
  sort: string;
}

const EMPTY: FormState = { name: '', categoryId: '', description: '', imageUrl: '', pinned: false, sort: '0' };

export function AdminDishFormPage({ id }: { id: string | null }) {
  const backend = useBackend();
  const toast = useToast();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [categories, setCategories] = useState<Category[]>([]);
  const [wishId, setWishId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingImage, setPendingImage] = useState<File | null>(null);

  useEffect(() => {
    void (async () => {
      const categoryList = await backend.listCategories().catch(() => [] as Category[]);
      setCategories(categoryList);

      if (id) {
        const page = await backend.listDishes({ limit: 200 }).catch(() => null);
        const dish = page?.items.find((item) => item.id === id);
        if (dish) {
          setForm({
            name: dish.name,
            categoryId: dish.categoryId,
            description: dish.description,
            imageUrl: dish.imageUrl ?? '',
            pinned: dish.pinned,
            sort: String(dish.sort),
          });
        }
        return;
      }

      const raw = sessionStorage.getItem(WISH_PREFILL_KEY);
      if (raw) {
        sessionStorage.removeItem(WISH_PREFILL_KEY);
        try {
          const parsed = JSON.parse(raw) as { name?: string; wishId?: string };
          setForm((prev) => ({
            ...prev,
            name: parsed.name ?? '',
            categoryId: categoryList[0]?.id ?? '',
          }));
          setWishId(parsed.wishId ?? null);
          return;
        } catch {
          /* 忽略坏掉的预填数据 */
        }
      }
      setForm((prev) => ({ ...prev, categoryId: categoryList[0]?.id ?? '' }));
    })();
  }, [backend, id]);

  const pickImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast('只支持 JPG、PNG、WebP 图片', 'error');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast('图片不要超过 20MB', 'error');
      return;
    }
    setPendingImage(file);
  };

  const applyCropped = async (blob: Blob) => {
    setPendingImage(null);
    setUploading(true);
    try {
      const url = await backend.uploadImage(blob);
      setForm((prev) => ({ ...prev, imageUrl: url }));
      toast('图片已更新');
    } catch (error) {
      toast(error instanceof Error ? error.message : '上传失败', 'error');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!form.name.trim()) {
      toast('菜名不能空着', 'error');
      return;
    }
    if (!form.categoryId) {
      toast('先选一个分类', 'error');
      return;
    }
    setBusy(true);
    try {
      const input: DishInput & { id?: string } = {
        name: form.name.trim(),
        categoryId: form.categoryId,
        description: form.description.trim(),
        imageUrl: form.imageUrl,
        pinned: form.pinned,
        sort: Number(form.sort) || 0,
      };
      if (id) input.id = id;
      await backend.saveDish(input);
      if (wishId) {
        await backend.setWishStatus(wishId, 'done').catch(() => undefined);
      }
      toast(id ? '已保存' : '已添加');
      navigate('/admin/dishes');
    } catch (error) {
      toast(error instanceof Error ? error.message : '保存失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!id) return;
    try {
      await backend.deleteDish(id);
      toast('菜品已删除');
      navigate('/admin/dishes');
    } catch (error) {
      toast(error instanceof Error ? error.message : '删除失败', 'error');
    }
  };

  return (
    <div className="page admin">
      <header className="page-head">
        <div>
          <button type="button" className="btn btn--ghost small" onClick={() => navigate('/admin/dishes')}>
            ← 返回
          </button>
          <h1>{id ? '编辑菜品' : '新菜品'}</h1>
          {wishId ? <p className="muted">来自愿望单，保存后会把那条愿望标记为已完成。</p> : null}
        </div>
      </header>

      <div className="form">
        <div className="field">
          <span>图片</span>
          <div className="image-picker">
            <DishImage src={form.imageUrl} alt="菜品图片" className="image-preview" />
            <div className="image-picker-actions">
              <label className="btn btn--ghost small">
                {uploading ? '上传中…' : '选择图片'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={pickImage}
                  hidden
                />
              </label>
              {form.imageUrl ? (
                <button type="button" className="btn btn--ghost small" onClick={() => setForm((prev) => ({ ...prev, imageUrl: '' }))}>
                  移除图片
                </button>
              ) : null}
            </div>
          </div>
          <p className="muted small">选好图可以拖动裁切，卡片按 4:3 展示。</p>
        </div>

        <label className="field">
          <span>菜名</span>
          <input
            type="text"
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            maxLength={40}
          />
        </label>

        <label className="field">
          <span>分类</span>
          <select value={form.categoryId} onChange={(event) => setForm((prev) => ({ ...prev, categoryId: event.target.value }))}>
            <option value="">请选择</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>介绍</span>
          <textarea
            rows={4}
            value={form.description}
            onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
            placeholder="一句到几句，说说这道菜"
            maxLength={200}
          />
        </label>

        <div className="field-row">
          <label className="field">
            <span>排序（小的在前）</span>
            <input
              type="number"
              value={form.sort}
              onChange={(event) => setForm((prev) => ({ ...prev, sort: event.target.value }))}
            />
          </label>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={form.pinned}
              onChange={(event) => setForm((prev) => ({ ...prev, pinned: event.target.checked }))}
            />
            <span>置顶这道菜</span>
          </label>
        </div>

        <div className="actions">
          <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={busy || uploading}>
            {busy ? '保存中…' : '保存'}
          </button>
          {id ? <InlineConfirm label="删除这道菜" question="删除后相关收藏和评价会一起消失，确定？" onConfirm={() => void remove()} /> : null}
        </div>
      </div>

      {pendingImage ? (
        <ImageCropDialog
          file={pendingImage}
          onCancel={() => setPendingImage(null)}
          onDone={(blob) => void applyCropped(blob)}
        />
      ) : null}
    </div>
  );
}
