import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import './styles.css';

// Netlify 免费版会在右下角注入「Powered by Netlify」徽章，它会浮在底部 tab 上。
// 仅在 netlify.app 部署时给底栏多留一条空间，换自定义域名/EdgeOne 后自动恢复原样。
if (/\.netlify\.app$/i.test(window.location.hostname)) {
  document.documentElement.classList.add('is-netlify-host');
}

const root = document.getElementById('root');
if (!root) throw new Error('缺少 #root 挂载点');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
