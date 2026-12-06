import type { MenuBackend } from './backend.ts';
import { LocalBackend } from './localBackend.ts';
import { SupabaseBackend } from './supabaseBackend.ts';

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_ANON_KEY__: string;

function envValue(injected: string): string {
  return typeof injected === 'string' ? injected.trim() : '';
}

const supabaseUrl = envValue(import.meta.env.VITE_SUPABASE_URL ?? '') || envValue(__SUPABASE_URL__);
const supabaseAnonKey = envValue(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '') || envValue(__SUPABASE_ANON_KEY__);

/** 配了 Supabase 就用共享后端；没配就回退到本地演示模式。 */
export const usingSupabase = Boolean(supabaseUrl && supabaseAnonKey);

let instance: MenuBackend | null = null;
let localInstance: MenuBackend | null = null;

/** 冒烟测试与本地调试用：地址后面加 ?backend=local 就强制走本地存储，不碰 Supabase。 */
export function forcedLocalBackend(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('backend') === 'local';
}

/** 全应用共用一个实例：避免 StrictMode 下重复创建 GoTrueClient。 */
export function createBackend(): MenuBackend {
  if (forcedLocalBackend()) {
    localInstance ??= new LocalBackend();
    return localInstance;
  }
  if (!instance) {
    instance = usingSupabase ? new SupabaseBackend(supabaseUrl, supabaseAnonKey) : new LocalBackend();
  }
  return instance;
}
