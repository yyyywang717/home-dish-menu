import { memo, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { MenuBackend } from '../data/backend.ts';
import { createBackend } from '../data/createBackend.ts';
import { devFault } from './debug.ts';
import type { Session } from '../data/types.ts';
import { navigate, useRoute, type Route } from './router.ts';
import { ToastProvider } from '../ui/components.tsx';
import { MenuPage } from '../features/MenuPage.tsx';
import { DishSheet } from '../features/DishSheet.tsx';
import { WishesPage } from '../features/WishesPage.tsx';
import { FavoritesPage } from '../features/FavoritesPage.tsx';
import { MePage } from '../features/MePage.tsx';
import { AdminLoginPage } from '../features/admin/AdminLoginPage.tsx';
import { AdminHomePage } from '../features/admin/AdminHomePage.tsx';
import { AdminDishesPage } from '../features/admin/AdminDishesPage.tsx';
import { AdminDishFormPage } from '../features/admin/AdminDishFormPage.tsx';
import { AdminCategoriesPage } from '../features/admin/AdminCategoriesPage.tsx';
import { AdminRecipesPage } from '../features/admin/AdminRecipesPage.tsx';
import { AdminShoppingPage } from '../features/admin/AdminShoppingPage.tsx';
import { AdminSupportPage } from '../features/admin/AdminSupportPage.tsx';
import { SupportPage } from '../features/SupportPage.tsx';
import { AdminRecipeFormPage } from '../features/admin/AdminRecipeFormPage.tsx';
import { AdminRecipeDetailPage } from '../features/admin/AdminRecipeDetailPage.tsx';

interface SessionValue {
  session: Session;
  readOnly: boolean;
  refresh: () => Promise<void>;
}

/** 只读降级时没有会话，但页面仍要能渲染，用一个不可写的占位身份顶上。 */
const StableMenuPage = memo(MenuPage);
const READONLY_SESSION: Session = { userId: 'readonly', nickname: '访客', role: 'guest', anonymous: true };

const BackendContext = createContext<MenuBackend | null>(null);
const SessionContext = createContext<SessionValue | null>(null);

export function useBackend(): MenuBackend {
  const backend = useContext(BackendContext);
  if (!backend) throw new Error('缺少后端');
  return backend;
}

export function useSessionValue(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('缺少会话');
  return value;
}

export function useReadOnly(): boolean {
  return useContext(SessionContext)?.readOnly ?? false;
}

interface NavItem {
  path: string;
  label: string;
  match: (route: Route) => boolean;
  icon: 'bowl' | 'spark' | 'heart' | 'user' | 'gear';
}

const guestNav: NavItem[] = [
  { path: '/', label: '菜单', match: (r) => r.name === 'menu' || r.name === 'dish', icon: 'bowl' },
  { path: '/wishes', label: '愿望', match: (r) => r.name === 'wishes', icon: 'spark' },
  { path: '/favorites', label: '收藏', match: (r) => r.name === 'favorites', icon: 'heart' },
  { path: '/me', label: '我的', match: (r) => r.name === 'me', icon: 'user' },
];

const adminNav: NavItem[] = [
  { path: '/admin', label: '管理', match: (r) => r.name.startsWith('admin') && r.name !== 'admin-login', icon: 'gear' },
];

function NavIcon({ name }: { name: NavItem['icon'] }) {
  const paths: Record<NavItem['icon'], string> = {
    bowl: 'M4 11h16a8 8 0 0 1-16 0Zm4-7c0 1.2 1 1.8 1 3M12 3c0 1.2 1 1.8 1 3M16 4c0 1.2 1 1.8 1 3',
    spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z',
    heart: 'M12 4.2l2.4 5 5.5.8-4 3.9 1 5.5-4.9-2.6-4.9 2.6 1-5.5-4-3.9 5.5-.8Z',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
    gear: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8-3.5a8 8 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a8 8 0 0 0-2-1.2L13.3 3h-4l-.3 2.7a8 8 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a8 8 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a8 8 0 0 0 2 1.2l.3 2.7h4l.3-2.7a8 8 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z',
  };
  return (
    <svg viewBox="0 0 24 24" className="nav-icon" aria-hidden="true">
      <path d={paths[name]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function NavLinks({ items, route }: { items: NavItem[]; route: Route }) {
  return (
    <ul className="nav-list">
      {items.map((item) => (
        <li key={item.path}>
          <button
            type="button"
            className={`nav-link${item.match(route) ? ' is-active' : ''}`}
            onClick={() => navigate(item.path)}
            aria-current={item.match(route) ? 'page' : undefined}
          >
            <NavIcon name={item.icon} />
            <span>{item.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function App() {
  const [backend] = useState<MenuBackend>(() => createBackend());
  if (import.meta.env.DEV) {
    (window as unknown as { __backend?: MenuBackend }).__backend = backend;
  }
  const [session, setSession] = useState<Session | null>(null);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const route = useRoute();

  const bootstrap = useCallback(async () => {
    try {
      if (devFault('nosession')) throw new Error('连不上服务器（调试用）');
      const existing = await backend.session();
      const next = existing ?? (await backend.signInAnonymous());
      setSession(next);
      setBootError(null);
      setReadOnly(false);
    } catch (error) {
      setBootError(error instanceof Error ? error.message : '初始化失败');
    } finally {
      setBooting(false);
    }
  }, [backend]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // 换页回到顶部；但「打开/关闭详情弹层」不算换页，列表位置必须原地保留
  // 详情是弹层，底层仍是菜单页：key 不能变，否则整页重挂会丢滚动位置
  const viewName = route.name === 'dish' ? 'menu' : route.name;
  const routeKey = `${viewName}:${'id' in route && route.name !== 'dish' ? route.id : ''}`;
  const previousRoute = useRef(route.name);
  useEffect(() => {
    const from = previousRoute.current;
    previousRoute.current = route.name;
    if (route.name === 'dish' || from === 'dish') return;
    window.scrollTo({ top: 0 });
  }, [route.name, 'id' in route ? route.id : '']);

  const refresh = useCallback(async () => {
    setSession(await backend.session());
  }, [backend]);

  const browseOnly = () => {
    setSession({ userId: 'offline-guest', nickname: '离线访客', role: 'guest', anonymous: true });
    setReadOnly(true);
    setBootError(null);
    setBooting(false);
  };

  const navItems = useMemo(
    () => (session?.role === 'admin' ? [...guestNav.slice(0, 3), ...adminNav, guestNav[3]] : guestNav),
    [session?.role],
  );

  const needsAdmin =
    (route.name.startsWith('admin') && route.name !== 'admin-login') || route.name.startsWith('recipe-book');
  const guardBlocked = needsAdmin && session?.role !== 'admin';

  let page: React.ReactNode;
  if (booting) {
    page = <div className="boot">正在摆碗筷…</div>;
  } else if (bootError) {
    page = (
      <div className="status-block">
        <p>{bootError}</p>
        <p className="muted small">连不上也没关系，可以先只看菜单，收藏和点菜要等连上以后才能用。</p>
        <div className="row-actions">
          <button type="button" className="btn btn--primary" onClick={() => void bootstrap()}>
            重试
          </button>
          <button type="button" className="btn btn--ghost" onClick={browseOnly}>
            先只读浏览
          </button>
        </div>
      </div>
    );
  } else if (guardBlocked || route.name === 'admin-login') {
    page = <AdminLoginPage />;
  } else {
    switch (route.name) {
      case 'menu':
        page = <StableMenuPage />;
        break;
      case 'dish':
        page = <StableMenuPage />;
        break;
      case 'wishes':
        page = <WishesPage />;
        break;
      case 'favorites':
        page = <FavoritesPage />;
        break;
      case 'me':
        page = <MePage />;
        break;
      case 'admin-home':
        page = <AdminHomePage />;
        break;
      case 'admin-dishes':
        page = <AdminDishesPage />;
        break;
      case 'admin-dish':
        page = <AdminDishFormPage id={route.id} />;
        break;
      case 'admin-categories':
        page = <AdminCategoriesPage />;
        break;
      case 'admin-recipes':
        page = <AdminRecipesPage />;
        break;
      case 'admin-support':
        page = <AdminSupportPage />;
        break;
      case 'admin-shopping':
        page = <AdminShoppingPage />;
        break;
      case 'admin-recipe':
        page = <AdminRecipeFormPage id={route.id} />;
        break;
      case 'admin-recipe-detail':
        page = <AdminRecipeDetailPage id={route.id} />;
        break;
      case 'support':
        page = <SupportPage />;
        break;
      case 'recipe-book':
        page = <AdminRecipesPage readOnly />;
        break;
      case 'recipe-book-detail':
        page = <AdminRecipeDetailPage id={route.id} readOnly />;
        break;
      default:
        page = (
          <div className="status-block">
            <p>这个页面不存在</p>
            <button type="button" className="btn btn--primary" onClick={() => navigate('/')}>
              回到菜单
            </button>
          </div>
        );
    }
  }

  const effectiveSession = session ?? (readOnly || bootError ? READONLY_SESSION : null);

  return (
    <BackendContext.Provider value={backend}>
      <SessionContext.Provider value={effectiveSession ? { session: effectiveSession, readOnly, refresh } : null}>
        <ToastProvider>
          <div className={`app${route.name === 'dish' ? ' is-sheet-open' : ''}`}>
            <aside className="sidebar">
              <nav aria-label="主导航">
                <NavLinks items={navItems} route={route} />
              </nav>
              <div className="sidebar-foot">
                <span className="chip">{session?.nickname ?? '访客'}</span>
                <span className="muted small">{session?.role === 'admin' ? '管理员' : '匿名访客'}</span>
              </div>
            </aside>

            <main className="main">
              <div className="main-inner">
              <div className="route-view" key={routeKey}>
              {readOnly ? (
                <div className="notice" role="status">
                  现在是只读浏览：收藏、评分和许愿暂时不可用。
                </div>
              ) : null}
              {effectiveSession ? page : <div className="status-block"><p>正在载入…</p></div>}
              </div>
              </div>
            </main>

            <nav className="tabbar" aria-label="主导航">
              {guestNav.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  className={`tab${item.match(route) ? ' is-active' : ''}`}
                  onClick={() => navigate(item.path)}
                >
                  <NavIcon name={item.icon} />
                  <span>{item.label}</span>
                </button>
              ))}
              {session?.role === 'admin' ? (
                <button
                  type="button"
                  className={`tab${sectionIsAdmin(route) ? ' is-active' : ''}`}
                  onClick={() => navigate('/admin')}
                >
                  <NavIcon name="gear" />
                  <span>管理</span>
                </button>
              ) : null}
            </nav>
            {route.name === 'dish' && effectiveSession && !bootError ? <DishSheet key={route.id} id={route.id} /> : null}
          </div>
        </ToastProvider>
      </SessionContext.Provider>
    </BackendContext.Provider>
  );
}

function sectionIsAdmin(route: Route): boolean {
  return route.name.startsWith('admin');
}
