import { useState } from 'react';
import { useBackend, useSessionValue } from '../../app/App.tsx';
import { navigate } from '../../app/router.ts';
import { useToast } from '../../ui/components.tsx';

export function AdminLoginPage() {
  const backend = useBackend();
  const { refresh } = useSessionValue();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await backend.signInAdmin(email.trim(), password);
      await refresh();
      toast('欢迎回来');
      navigate('/admin');
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : '登录失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page auth">
      <div className="auth-card">
        <h1>主理人登录</h1>
        <p className="muted">登录后可以增删菜品、改分类、写菜谱。</p>

        <form onSubmit={(event) => void submit(event)} className="form">
          <label className="field">
            <span>邮箱</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>密码</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>

          {error ? <p className="form-error" role="alert">{error}</p> : null}

          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? '登录中…' : '登录'}
          </button>
        </form>

        <p className="muted small">
          本地演示账号：<code>admin@home.local</code> / <code>home123</code>
          <br />
          接入 Supabase 后换成你自己的邮箱密码。
        </p>
        <button type="button" className="btn btn--ghost" onClick={() => navigate('/')}>
          回菜单
        </button>
      </div>
    </div>
  );
}
