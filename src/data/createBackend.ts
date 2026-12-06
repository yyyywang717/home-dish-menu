import type { MenuBackend } from '../data/backend.ts';
import { LocalBackend } from '../data/localBackend.ts';

/**
 * 目前只有本地后端：数据存在浏览器里，适合先把界面和交互跑起来。
 * 接 Supabase 时在这里按环境变量切换（见 tasks.md 第 9 组）。
 */
export function createBackend(): MenuBackend {
  return new LocalBackend();
}
