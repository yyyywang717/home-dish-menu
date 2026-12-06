import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * 连接配置的读取顺序：
 * 1) 环境变量 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY（部署时用）
 * 2) 项目根目录的 supabase.local.json（本地开发，已 gitignore，避免把 key 写进代码）
 * 3) 两样都没有 → 自动回退到本地演示模式（LocalBackend）
 */
function readLocalConfig(): { url: string; anonKey: string } {
  const file = resolve(process.cwd(), 'supabase.local.json');
  if (!existsSync(file)) return { url: '', anonKey: '' };
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as { url?: string; anonKey?: string };
    return { url: parsed.url ?? '', anonKey: parsed.anonKey ?? '' };
  } catch {
    return { url: '', anonKey: '' };
  }
}

const local = readLocalConfig();
const supabaseUrl = process.env.VITE_SUPABASE_URL || local.url;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || local.anonKey;

// 在 Vercel 上构建时如果没配环境变量，会静默打包成「本地演示版」——
// 上线后看起来能用，但数据全存在各自的浏览器里。宁可直接构建失败。
if (process.env.VERCEL && (!supabaseUrl || !supabaseAnonKey)) {
  throw new Error(
    '缺少 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY：请在 Vercel 项目的 Environment Variables 里配置后重新部署。',
  );
}

export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    __SUPABASE_URL__: JSON.stringify(supabaseUrl),
    __SUPABASE_ANON_KEY__: JSON.stringify(supabaseAnonKey),
  },
  server: { port: 5183, host: '127.0.0.1' },
  preview: { port: 4183 },
  build: { target: 'es2022' },
});
