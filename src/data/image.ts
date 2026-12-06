export interface CompressOptions {
  maxSide?: number;
  quality?: number;
}

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

/** 上传前压缩：最长边 1600px、JPEG 0.82，避免手机原图把流量和存储吃光。 */
export async function compressImage(file: Blob, options: CompressOptions = {}): Promise<Blob> {
  if (!ACCEPTED.includes(file.type)) {
    throw new Error('只支持 JPG、PNG、WebP 图片');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('图片不能超过 5MB');
  }
  const maxSide = options.maxSide ?? 1600;
  const quality = options.quality ?? 0.82;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('浏览器不支持图片压缩');
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((result) => resolve(result), 'image/jpeg', quality),
  );
  if (!blob) throw new Error('图片压缩失败');
  return blob;
}
