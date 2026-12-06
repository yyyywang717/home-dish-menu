import { navigate } from '../../app/router.ts';

const entries = [
  { path: '/admin/dishes', title: '菜品管理' },
  { path: '/admin/categories', title: '分类管理' },
  { path: '/admin/recipes', title: '菜谱管理' },
  { path: '/admin/support', title: '支持设置' },
];

export function AdminHomePage() {
  return (
    <div className="page admin">
      <header className="page-head">
        <div>
          <h1>管理</h1>
        </div>
      </header>

      <ul className="link-list admin-home">
        {entries.map((entry) => (
          <li key={entry.path}>
            <button type="button" onClick={() => navigate(entry.path)}>
              <span className="admin-home-text">
                <span className="admin-home-title">{entry.title}</span>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
