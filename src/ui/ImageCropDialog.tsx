import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const MAX_OUTPUT = 1200;

interface CropProps {
  file: File;
  aspect?: number;
  title?: string;
  onCancel: () => void;
  onDone: (blob: Blob) => void;
}

export function ImageCropDialog({ file, aspect = 4 / 3, title = '裁切图片', onCancel, onDone }: CropProps) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [frame, setFrame] = useState({ w: 320, h: 240 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  // 直接解码成位图，不用 objectURL（StrictMode 下 URL 会被提前 revoke 导致解码失败）
  useEffect(() => {
    let alive = true;
    let created: ImageBitmap | null = null;
    createImageBitmap(file)
      .then((result) => {
        created = result;
        if (alive) setBitmap(result);
        else result.close();
      })
      .catch(() => cancelRef.current());
    return () => {
      alive = false;
      if (created) created.close();
    };
  }, [file]);

  useEffect(() => {
    const measure = () => {
      const maxW = Math.min(window.innerWidth - 84, 380);
      const maxH = window.innerHeight * 0.46;
      let w = maxW;
      let h = w / aspect;
      if (h > maxH) {
        h = maxH;
        w = h * aspect;
      }
      setFrame({ w: Math.round(w), h: Math.round(h) });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [aspect]);

  const baseScale = bitmap ? Math.max(frame.w / bitmap.width, frame.h / bitmap.height) : 1;
  const scale = baseScale * zoom;

  const clamp = useCallback(
    (x: number, y: number, s: number) => {
      if (!bitmap) return { x: 0, y: 0 };
      return {
        x: Math.min(0, Math.max(frame.w - bitmap.width * s, x)),
        y: Math.min(0, Math.max(frame.h - bitmap.height * s, y)),
      };
    },
    [frame.w, frame.h, bitmap],
  );

  // 图准备好后放到中间
  useEffect(() => {
    if (!bitmap) return;
    const s = Math.max(frame.w / bitmap.width, frame.h / bitmap.height);
    setOffset({ x: (frame.w - bitmap.width * s) / 2, y: (frame.h - bitmap.height * s) / 2 });
  }, [bitmap, frame.w, frame.h]);

  // 预览画到 canvas 上
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !bitmap) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(frame.w * dpr);
    canvas.height = Math.round(frame.h * dpr);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      bitmap,
      offset.x * dpr,
      offset.y * dpr,
      bitmap.width * scale * dpr,
      bitmap.height * scale * dpr,
    );
  }, [bitmap, offset, scale, frame]);

  const applyZoom = (next: number, anchor?: { x: number; y: number }) => {
    const clamped = Math.min(3, Math.max(1, next));
    const oldS = baseScale * zoom;
    const newS = baseScale * clamped;
    const point = anchor ?? { x: frame.w / 2, y: frame.h / 2 };
    const ratio = newS / oldS;
    setOffset((prev) =>
      clamp(point.x - (point.x - prev.x) * ratio, point.y - (point.y - prev.y) * ratio, newS),
    );
    setZoom(clamped);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancelRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchRef.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    } else {
      dragRef.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.current.size === 2 && pinchRef.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      applyZoom(pinchRef.current.zoom * (dist / pinchRef.current.dist));
      return;
    }

    if (dragRef.current) {
      setOffset(
        clamp(
          dragRef.current.ox + (event.clientX - dragRef.current.x),
          dragRef.current.oy + (event.clientY - dragRef.current.y),
          scale,
        ),
      );
    }
  };

  const endPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchRef.current = null;
    if (pointers.current.size === 0) dragRef.current = null;
  };

  const confirm = () => {
    if (!bitmap) return;
    setSaving(true);
    const sourceW = frame.w / scale;
    const sourceH = frame.h / scale;
    const shrink = Math.min(1, MAX_OUTPUT / Math.max(sourceW, sourceH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sourceW * shrink));
    canvas.height = Math.max(1, Math.round(sourceH * shrink));
    const context = canvas.getContext('2d');
    if (!context) {
      setSaving(false);
      return;
    }
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      bitmap,
      -offset.x / scale,
      -offset.y / scale,
      sourceW,
      sourceH,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    canvas.toBlob(
      (blob) => {
        setSaving(false);
        if (blob) onDone(blob);
        else cancelRef.current();
      },
      'image/jpeg',
      0.88,
    );
  };

  return createPortal(
    <div className="crop-layer" role="dialog" aria-modal="true" aria-label={title}>
      <div className="crop-card">
        <h2>{title}</h2>
        <p className="muted small">拖动图片调整位置，捏合或拉动滑块缩放。</p>

        <div
          className="crop-frame"
          style={{ width: frame.w, height: frame.h }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
        >
          <canvas ref={canvasRef} style={{ width: frame.w, height: frame.h }} />
          {bitmap ? null : <span className="muted small">正在打开图片…</span>}
          <div className="crop-grid" aria-hidden="true" />
        </div>

        <label className="crop-zoom">
          <span className="muted small">缩放</span>
          <input
            type="range"
            min="1"
            max="3"
            step="0.01"
            value={zoom}
            onChange={(event) => applyZoom(Number(event.target.value))}
          />
        </label>

        <div className="actions">
          <button type="button" className="btn btn--ghost" onClick={() => cancelRef.current()}>
            取消
          </button>
          <button type="button" className="btn btn--primary" onClick={confirm} disabled={!bitmap || saving}>
            {saving ? '处理中…' : '使用这张'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
