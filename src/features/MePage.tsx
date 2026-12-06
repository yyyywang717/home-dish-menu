import { useEffect, useRef, useState } from 'react';
import { useBackend, useSessionValue } from '../app/App.tsx';
import { navigate } from '../app/router.ts';
import { compressImage } from '../data/image.ts';
import { useToast } from '../ui/components.tsx';
import { ImageCropDialog } from '../ui/ImageCropDialog.tsx';

export function MePage() {
  const backend = useBackend();
  const { session, refresh } = useSessionValue();
  const toast = useToast();
  const isAdmin = session.role === 'admin';

  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(session.nickname);
  const [busy, setBusy] = useState<'name' | 'avatar' | null>(null);
  const [pendingAvatar, setPendingAvatar] = useState<File | null>(null);
  const press = useRef<{ timer: number | null; fired: boolean }>({ timer: null, fired: false });

  useEffect(() => {
    setDraft(session.nickname);
  }, [session.nickname]);

  useEffect(() => () => {
    if (press.current.timer) window.clearTimeout(press.current.timer);
  }, []);

  const startPress = () => {
    press.current.fired = false;
    press.current.timer = window.setTimeout(() => {
      press.current.fired = true;
      navigate('/admin/login');
    }, 700);
  };

  const stopPress = () => {
    if (press.current.timer) window.clearTimeout(press.current.timer);
    press.current.timer = null;
  };

  const openPicker = () => {
    if (press.current.fired) {
      press.current.fired = false;
      return;
    }
    fileRef.current?.click();
  };

  const saveName = async () => {
    const name = draft.trim();
    if (!name) {
      toast('名字不能为空', 'error');
      return;
    }
    setBusy('name');
    try {
      await backend.updateProfile({ nickname: name });
      await refresh();
      toast('名字已更新');
    } catch (error) {
      toast(error instanceof Error ? error.message : '改名失败', 'error');
    } finally {
      setBusy(null);
    }
  };

  const pickAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast('只支持 JPG、PNG、WebP 图片', 'error');
      return;
    }
    setPendingAvatar(file);
  };

  const applyAvatar = async (blob: Blob) => {
    setPendingAvatar(null);
    setBusy('avatar');
    try {
      const small = await compressImage(blob, { maxSide: 300, quality: 0.86 });
      const url = await backend.uploadAvatar(small);
      await backend.updateProfile({ avatarUrl: url });
      await refresh();
      toast('头像已更新');
    } catch (error) {
      toast(error instanceof Error ? error.message : '换头像失败', 'error');
    } finally {
      setBusy(null);
    }
  };

  const resetGuest = async () => {
    try {
      await backend.signOut();
      await backend.signInAnonymous();
      await refresh();
      toast('换了一个新的访客身份');
    } catch (error) {
      toast(error instanceof Error ? error.message : '操作失败', 'error');
    }
  };

  const leaveAdmin = async () => {
    try {
      await backend.signOut();
      await backend.signInAnonymous();
      await refresh();
      toast('已退出管理员');
      navigate('/');
    } catch (error) {
      toast(error instanceof Error ? error.message : '操作失败', 'error');
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>我的</h1>
          <p className="muted">{isAdmin ? '你现在是管理员' : '匿名访客，不用注册'}</p>
        </div>
      </header>

      <section className="card profile">
        <button
          type="button"
          className="avatar avatar-button"
          onClick={openPicker}
          onPointerDown={startPress}
          onPointerUp={stopPress}
          onPointerCancel={stopPress}
          onPointerLeave={stopPress}
          onContextMenu={(event) => event.preventDefault()}
          aria-label="换头像"
          disabled={busy === 'avatar'}
        >
          {session.avatarUrl ? (
            <img src={session.avatarUrl} alt="" />
          ) : (
            <span>{session.nickname.slice(0, 1)}</span>
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(event) => void pickAvatar(event)}
        />
        <div className="profile-edit-wrap">
        <div className="profile-edit">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={16}
            aria-label="我的名字"
            placeholder="给自己起个名字"
          />
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => void saveName()}
            disabled={busy !== null || draft.trim() === session.nickname}
          >
            {busy === 'name' ? '保存中' : '保存'}
          </button>
        </div>
          <p className="muted small profile-hint">点头像可以换一张</p>
        </div>
      </section>

      {pendingAvatar ? (
        <ImageCropDialog
          file={pendingAvatar}
          aspect={1}
          title="裁切头像"
          onCancel={() => setPendingAvatar(null)}
          onDone={(blob) => void applyAvatar(blob)}
        />
      ) : null}

      {isAdmin ? null : (
        <ul className="link-list">
          <li>
            <button type="button" onClick={() => navigate('/support')}>
              <span>支持创作者</span>
              <span aria-hidden="true">›</span>
            </button>
          </li>
        </ul>
      )}

      {isAdmin ? (
        <ul className="link-list">
          <li>
            <button type="button" onClick={() => navigate('/recipes')}>
              <span>菜谱</span>
              <span aria-hidden="true">›</span>
            </button>
          </li>
          <li>
            <button type="button" onClick={() => navigate('/admin/shopping')}>
              <span>采购清单</span>
              <span aria-hidden="true">›</span>
            </button>
          </li>
        </ul>
      ) : null}

      <section className="note">
        <h2>关于数据</h2>
        <p className="muted small">
          {backend.mode === 'supabase'
            ? '已接入共享后端：家人朋友打开同一个网址，看到的是同一份菜单、愿望和评论。'
            : '当前是本地演示模式：菜品、收藏、愿望都存在这台设备的浏览器里，换台设备看不到。接入共享后端后，家人朋友打开同一个网址就能互相看见。'}
        </p>
      </section>

      <div className="actions">
        {isAdmin ? (
          <button type="button" className="btn btn--ghost" onClick={() => void leaveAdmin()}>
            退出管理员
          </button>
        ) : (
          <button type="button" className="btn btn--ghost" onClick={() => void resetGuest()}>
            换个访客身份
          </button>
        )}
      </div>
    </div>
  );
}
