/**
 * 端到端冒烟：用 CDP 驱动真实浏览器，点真按钮，检查真实状态。
 * 用法：node scripts/smoke.mjs [baseUrl]
 */
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const base = process.argv[2] ?? 'http://127.0.0.1:5183';
const port = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--disable-breakpad',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=/tmp/dsh-smoke-${port}`,
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'ignore'] },
);
process.on('exit', () => chrome.kill('SIGKILL'));

async function devtoolsUrl() {
  for (let i = 0; i < 100; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return (await res.json()).webSocketDebuggerUrl;
    } catch {
      /* 等 */
    }
    await delay(100);
  }
  throw new Error('Chrome 没有启动');
}

const ws = new WebSocket(await devtoolsUrl());
await new Promise((ok, fail) => {
  ws.addEventListener('open', ok, { once: true });
  ws.addEventListener('error', fail, { once: true });
});

let seq = 0;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  }
});

function send(method, params = {}, sessionId) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', {
  width: 414, height: 896, deviceScaleFactor: 1, mobile: true,
}, sessionId);

async function shoot(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
  const { writeFileSync, mkdirSync } = await import('node:fs');
  mkdirSync('screenshots', { recursive: true });
  writeFileSync(`screenshots/${name}.png`, Buffer.from(data, 'base64'));
  console.log(`  ↳ 截图 screenshots/${name}.png`);
}

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', {
    expression: `(async () => { ${expression} })()`,
    awaitPromise: true,
    returnByValue: true,
  }, sessionId);
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description ?? '页面脚本报错');
  }
  return result.result.value;
}

const waitFor = async (expression, label, timeout = 4000) => {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await evaluate(`return Boolean(${expression});`)) return;
    await delay(120);
  }
  throw new Error(`等待超时：${label}`);
};

const go = async (path) => {
  // 固定用本地后端：冒烟验证的是交互逻辑，不该受线上数据/网络影响
  await send('Page.navigate', { url: `${base}/?backend=local#${path}` }, sessionId);
  await delay(650);
};

let passed = 0;
const check = (ok, label) => {
  if (!ok) throw new Error(`✗ ${label}`);
  passed += 1;
  console.log(`✓ ${label}`);
};

try {
  await go('/');
  await evaluate("localStorage.clear(); return true;");
  await send('Page.reload', {}, sessionId);
  await delay(800);
  await waitFor("document.querySelectorAll('.card').length > 3", '菜单卡片');

  const dishName = await evaluate("return document.querySelector('.card h3').textContent;");
  check(dishName.length > 0, `菜单渲染出菜品：${dishName}`);

  // 搜索（4.2）
  await evaluate(`
    const input = document.querySelector('.searchbar input');
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setValue.apply(input, ['牛']);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  `);
  await delay(900);
  const searchHits = await evaluate("return [...document.querySelectorAll('.card')].map((card) => card.textContent);");
  check(
    searchHits.length >= 3 && searchHits.some((text) => text.includes('牛肉丸汤')),
    `搜索「牛」命中 ${searchHits.length} 道（含牛肉丸汤）`,
  );

  await evaluate(`
    const input = document.querySelector('.searchbar input');
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setValue.apply(input, ['']);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  `);
  await delay(900);

  // 分类切换（4.1）
  await evaluate(`
    const chip = [...document.querySelectorAll('.category-chips .chip')].find((c) => c.textContent.trim() === '海鲜');
    chip.click(); return true;
  `);
  await delay(700);
  const seaNames = await evaluate("return [...document.querySelectorAll('.card h3')].map((h) => h.textContent);");
  check(seaNames.length > 0 && !seaNames.includes('红烧肉'), `切到「海鲜」只剩该类：${seaNames.join('、')}`);

  await evaluate(`
    const chip = [...document.querySelectorAll('.category-chips .chip')].find((c) => c.textContent.trim() === '全部');
    chip.click(); return true;
  `);
  await delay(700);
  const backName = await evaluate("return document.querySelector('.card h3').textContent;");
  check(backName === dishName, '切回「全部」后置顶菜仍在第一位');

  // 收藏
  await evaluate("document.querySelector('.card .fav').click(); return true;");
  await delay(400);
  const favOn = await evaluate("return document.querySelector('.card .fav').getAttribute('aria-pressed');");
  check(favOn === 'true', '点卡片上的爱心后收藏状态变亮');
  const storedFavorites = await evaluate(`
    const raw = JSON.parse(localStorage.getItem('dish-menu:v1'));
    return Object.keys(raw.favorites ?? {}).length;
  `);
  check(storedFavorites === 1, '收藏写入本地存储');

  // 详情 + 许愿 + 打分
  await evaluate('window.scrollTo(0, 420); return true;');
  const pageScroll = await evaluate('return window.scrollY;');
  await evaluate("document.querySelector('.card-link').click(); return true;");
  await delay(700);
  await waitFor("document.querySelector('.sheet h1')", '详情 sheet 标题');
  const detailTitle = await evaluate("return document.querySelector('.sheet h1').textContent;");
  check(detailTitle === dishName, `点卡片从底部弹出详情 sheet：${detailTitle}`);
  const sheetRole = await evaluate("return document.querySelector('.sheet')?.getAttribute('role');");
  check(sheetRole === 'dialog', '详情是 dialog 语义');

  await evaluate(`
    const button = [...document.querySelectorAll('.actions .btn')].find((b) => b.textContent.includes('我想吃'));
    button.click(); return true;
  `);
  await delay(600);
  const wishToast = await evaluate("return document.querySelector('.toast')?.textContent ?? '';");
  check(wishToast.includes('许愿成功'), `详情页「我想吃」按钮可用：${wishToast.trim()}`);

  await evaluate("document.querySelectorAll('.stars.is-interactive .star')[3].click(); return true;");
  await delay(700);
  const avg = await evaluate("return document.querySelector('.detail-score strong').textContent;");
  check(avg === '4.0', `打 4 星后平均分显示 ${avg}`);

  // sheet 交互：拖拽跟手 → 回弹；大幅下拉 → 关闭；Esc → 关闭
  const grip = await evaluate(`return (() => {
    const r = document.querySelector('.sheet-handle').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + 6 };
  })();`);
  const mouse = (type, y, extra = {}) =>
    send('Input.dispatchMouseEvent', { type, x: grip.x, y, button: 'left', clickCount: 1, ...extra }, sessionId);

  await mouse('mousePressed', grip.y);
  for (let step = 1; step <= 8; step += 1) {
    await mouse('mouseMoved', grip.y + step * 10, { buttons: 1 });
    await delay(16);
  }
  const moved = await evaluate("return getComputedStyle(document.querySelector('.sheet')).transform;");
  check(moved.includes('80'), `拖动时 1:1 跟手：${moved}`);
  await shoot('sheet-dragging');
  await mouse('mouseReleased', grip.y + 80);
  await delay(800);
  const settled = await evaluate("return getComputedStyle(document.querySelector('.sheet')).transform;");
  check(settled === 'none' || settled.includes('0)'), `松手回弹：${settled}`);

  await mouse('mousePressed', grip.y);
  for (let step = 1; step <= 10; step += 1) {
    await mouse('mouseMoved', grip.y + step * 45, { buttons: 1 });
    await delay(12);
  }
  await mouse('mouseReleased', grip.y + 450);
  await delay(1000);
  const sheetGone = await evaluate("return !document.querySelector('.sheet');");
  const backHome = await evaluate('return location.hash;');
  check(sheetGone && backHome === '#/', '大幅下拉可以关掉 sheet 并回到菜单');

  await evaluate("document.querySelector('.card-link').click(); return true;");
  await delay(800);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId);
  await delay(900);
  const escClosed = await evaluate("return !document.querySelector('.sheet');");
  check(escClosed, 'Esc 可以关闭 sheet');
  const scrollKept = await evaluate('return window.scrollY;');
  check(scrollKept === pageScroll, `关掉弹窗后列表位置不变（${pageScroll}px）`);

  // 愿望单
  await go('/wishes');
  await waitFor("document.querySelector('.wish-list') || document.querySelector('.status-block')", '愿望页');
  const wishText = await evaluate("return document.querySelector('.wish-list')?.textContent ?? '';");
  check(wishText.includes(dishName), `愿望单里出现「${dishName}」`);

  // 收藏页
  await go('/favorites');
  await waitFor("document.querySelector('.card') || document.querySelector('.status-block')", '收藏页');
  const favCount = await evaluate("return document.querySelectorAll('.card').length;");
  check(favCount === 1, '收藏页有 1 道菜');

  // 评论：所有人可读可写，只能删自己的
  await go('/dishes/dish-01');
  await waitFor("document.querySelector('.sheet .comments')", '详情里的评论区');
  const commentsBefore = await evaluate("return document.querySelectorAll('.comment').length;");
  await evaluate(`(() => {
    const el = document.querySelector('.comment-input');
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    set.call(el, '冒烟测试写的一条评论');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await evaluate("[...document.querySelectorAll('.comment-form button')].find(b => b.textContent.trim() === '发布').click(); return true;");
  await delay(900);
  const commentsAfter = await evaluate("return document.querySelectorAll('.comment').length;");
  const ownDeleteButtons = await evaluate("return document.querySelectorAll('.comment .btn--danger').length;");
  check(commentsAfter === commentsBefore + 1, `评论区能发布新评论（${commentsBefore} → ${commentsAfter}）`);
  check(ownDeleteButtons === 1, '别人的评论没有删除按钮');

  // 自由文本许愿：菜单里没有的菜也能写
  await go('/wishes');
  await waitFor("document.querySelector('.wish-list') || document.querySelector('.status-block')", '愿望页');
  const wishesBefore = await evaluate("return document.querySelectorAll('.wish').length;");
  await evaluate(`(() => {
    const el = document.querySelector('.wish-form input');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(el, '酸菜鱼');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await evaluate("[...document.querySelectorAll('button')].find(b => b.textContent.trim() === '许愿').click(); return true;");
  await delay(900);
  const wishesAfter = await evaluate("return document.querySelectorAll('.wish').length;");
  const freeWishText = await evaluate("return [...document.querySelectorAll('.wish')].map(w => w.textContent).join('|');");
  check(
    wishesAfter === wishesBefore + 1 && freeWishText.includes('菜单里还没有'),
    '菜单里没有的菜也能打字许愿',
  );

  // 愿望墙是公共的：换一个访客身份仍然能看到上一个人的愿望
  await go('/me');
  await evaluate("[...document.querySelectorAll('button')].find(b => b.textContent.trim() === '换个访客身份').click(); return true;");
  await delay(900);
  await go('/wishes');
  await waitFor("document.querySelector('.status-block') || document.querySelector('.wish-list')", '换身份后的愿望页');
  const otherGuestWishes = await evaluate("return document.querySelectorAll('.wish').length;");
  check(otherGuestWishes === wishesAfter, `换访客身份后仍能看到大家的愿望（${otherGuestWishes} 条）`);


  // 我的：改名 / 换头像 / 隐藏的主理人入口
  await go('/me');
  await evaluate(`(() => {
    const el = document.querySelector('.profile-edit input');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(el, '冒烟家人');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await evaluate("document.querySelector('.profile-edit button').click(); return true;");
  await delay(900);
  await go('/me');
  const renamed = await evaluate("return document.querySelector('.profile-edit input')?.value;");
  check(renamed === '冒烟家人', `改名字后回来还在：${renamed}`);

  const hasLoginEntry = await evaluate(
    "return [...document.querySelectorAll('button')].some(b => b.textContent.includes('我是主理人'));",
  );
  check(hasLoginEntry === false, '「我是主理人」入口已隐藏');

  await send('DOM.enable', {}, sessionId);
  const { root } = await send('DOM.getDocument', { depth: 1 }, sessionId);
  const { nodeId } = await send(
    'DOM.querySelector',
    { nodeId: root.nodeId, selector: '.profile input[type=file]' },
    sessionId,
  );
  await send(
    'DOM.setFileInputFiles',
    { nodeId, files: [`${process.cwd()}/screenshots/menu-mobile.png`] },
    sessionId,
  );
  await waitFor("document.querySelector('.crop-layer')", '头像裁切弹窗');
  await waitFor(
    "document.querySelector('.crop-card .btn--primary') && !document.querySelector('.crop-card .btn--primary').disabled",
    '头像裁切弹窗可用',
  );
  await evaluate("document.querySelector('.crop-card .btn--primary').click(); return true;");
  await delay(2000);
  const avatarSrc = await evaluate("return document.querySelector('.avatar img')?.src.slice(0, 22) ?? 'none';");
  check(avatarSrc.startsWith('data:image/'), `点头像可以换一张（裁切后）：${avatarSrc}`);

  // 支持创作者：访客能看到入口，支持页有微信/支付宝两张码
  const supportEntry = await evaluate(
    "return [...document.querySelectorAll('.link-list button')].some(b => b.textContent.includes('支持创作者'));",
  );
  check(supportEntry, '「我的」里有支持创作者入口');
  await go('/support');
  await waitFor("document.querySelector('.support-grid')", '支持页');
  const codeCount = await evaluate("return document.querySelectorAll('.support-card img').length;");
  check(codeCount === 2, `支持页有微信和支付宝两张收款码（${codeCount} 张）`);
  await evaluate("document.querySelector('.support-qr').click(); return true;");
  await waitFor("document.querySelector('.support-zoom')", '收款码放大层');
  await evaluate("document.querySelector('.support-zoom .btn--primary').click(); return true;");
  await delay(300);
  check(await evaluate("return !document.querySelector('.support-zoom');"), '放大层可以关闭');
  await go('/me');

  await evaluate(
    "document.querySelector('.avatar-button').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true;",
  );
  await delay(1000);
  const adminHash = await evaluate('return location.hash;');
  check(adminHash === '#/admin/login', '长按头像能进主理人登录');

  // 空态与错误态（3.4）
  await send('Page.navigate', { url: `${base}/?debug=error&backend=local` }, sessionId);
  await delay(1000);
  const errText = await evaluate("return document.querySelector('.status-block')?.textContent ?? '';");
  check(errText.includes('重试') || errText.includes('失败'), `debug=error 显示错误态：${errText.trim().slice(0, 20)}`);

  await send('Page.navigate', { url: `${base}/?debug=empty&backend=local` }, sessionId);
  await delay(1000);
  const emptyText = await evaluate("return document.querySelector('.status-block')?.textContent ?? '';");
  check(emptyText.trim().length > 0, `debug=empty 显示空态：${emptyText.trim().slice(0, 20)}`);

  // 管理员登录
  await go('/admin/dishes');
  await waitFor("document.querySelector('.auth-card form')", '登录表单');
  await evaluate(`
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    const [email, password] = document.querySelectorAll('.auth-card input');
    setValue.call(email, 'admin@home.local');
    email.dispatchEvent(new Event('input', { bubbles: true }));
    setValue.call(password, 'home123');
    password.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('.auth-card form').requestSubmit();
    return true;
  `);
  await waitFor("document.querySelector('.admin-home')", '管理首页');
  const hubEntries = await evaluate(
    "return [...document.querySelectorAll('.admin-home .admin-home-title')].map((el) => el.textContent);",
  );
  check(
    hubEntries.join('/') === '菜品管理/分类管理/菜谱管理/支持设置',
    `管理首页有四个入口：${hubEntries.join(' / ')}`,
  );
  await evaluate(
    "[...document.querySelectorAll('.admin-home button')].find((b) => b.textContent.includes('菜品管理')).click(); return true;",
  );
  await waitFor("document.querySelector('.admin-list') || document.querySelector('.status-block')", '后台菜品列表');
  const adminRows = await evaluate("return document.querySelectorAll('.admin-row').length;");
  check(adminRows > 3, `从管理首页进入菜品管理，列出 ${adminRows} 道菜`);
  await shoot('admin-dishes-mobile');

  const adminLinks = await evaluate(
    "return [...document.querySelectorAll('.admin-links button')].map((b) => b.textContent.trim());",
  );
  check(!adminLinks.includes('愿望单'), `菜品管理里没有愿望单入口：${adminLinks.join(' / ')}`);

  // 主理人「我的」→ 只读菜谱
  await go('/me');
  const meRows = await evaluate("return [...document.querySelectorAll('.link-list button')].map((b) => b.textContent.trim());");
  check(meRows.some((text) => text.includes('菜谱')), '主理人「我的」里有菜谱入口');
  await evaluate("[...document.querySelectorAll('.link-list button')].find((b) => b.textContent.includes('菜谱')).click(); return true;");
  await delay(900);
  const bookTitle = await evaluate("return document.querySelector('h1')?.textContent ?? '';");
  const hasNewButton = await evaluate(
    "return !![...document.querySelectorAll('button')].find((b) => b.textContent.includes('新菜谱'));",
  );
  check(bookTitle === '菜谱' && hasNewButton === false, '菜谱页只能看，没有新建按钮');
  await evaluate("document.querySelector('.admin-row .btn').click(); return true;");
  await delay(900);
  const detailActions = await evaluate(
    "return [...document.querySelectorAll('.page-head .actions button')].map((b) => b.textContent.trim());",
  );
  check(detailActions.length === 0, '只读菜谱详情没有编辑/删除');
  await shoot('recipe-readonly-detail');
  await go('/admin/dishes');
  await waitFor("document.querySelector('.admin-row')", '回到菜品管理');

  // 置顶（7.6）
  await evaluate(`
    const row = [...document.querySelectorAll('.admin-row')].find((r) => r.textContent.includes('黑椒牛排'));
    const btn = [...row.querySelectorAll('button')].find((b) => b.textContent.trim() === '置顶');
    btn.click(); return true;
  `);
  await delay(800);
  await go('/');
  await waitFor("document.querySelector('.card')", '菜单');
  const topThree = await evaluate("return [...document.querySelectorAll('.card h3')].slice(0, 3).map((h) => h.textContent);");
  check(topThree.includes('黑椒牛排'), `置顶后进入前三：${topThree.join('、')}`);

  // 菜谱
  await go('/admin/recipes');
  await waitFor("document.querySelector('.admin-row')", '菜谱列表');
  await evaluate("document.querySelector('.admin-row .btn').click(); return true;");
  await delay(700);
  const steps = await evaluate("return document.querySelectorAll('.recipe-detail .step-list li').length;");
  const ingredients = await evaluate("return document.querySelectorAll('.recipe-detail .ingredient-list li').length;");
  check(steps >= 2 && ingredients >= 2, `菜谱详情显示 ${ingredients} 样食材、${steps} 步做法`);
  await shoot('recipe-detail-mobile');

  // 后台新建菜品表单能打开
  await go('/admin/dishes/new');
  await waitFor("document.querySelector('input[type=file]')", '新建菜品表单');
  check(await evaluate("return Boolean(document.querySelector('.form'))"), '新建菜品表单可打开');

  await go('/admin');
  const supportSettingEntry = await evaluate(
    "return [...document.querySelectorAll('.link-list button')].some(b => b.textContent.includes('支持设置'));",
  );
  check(supportSettingEntry, '管理首页有支持设置入口');
  await go('/admin/support');
  await waitFor("document.querySelector('.support-admin')", '支持设置页');
  const slotCount = await evaluate("return document.querySelectorAll('.support-admin-card').length;");
  check(slotCount === 2, `支持设置有两个上传位（${slotCount} 个）`);
  await go('/admin/dishes/new');

  // 选图后先裁切，再上传（4:3）
  const { root: formDoc } = await send('DOM.getDocument', { depth: 1 }, sessionId);
  const { nodeId: fileNode } = await send(
    'DOM.querySelector',
    { nodeId: formDoc.nodeId, selector: '.image-picker input[type=file]' },
    sessionId,
  );
  await send(
    'DOM.setFileInputFiles',
    { nodeId: fileNode, files: [`${process.cwd()}/screenshots/menu-mobile.png`] },
    sessionId,
  );
  await waitFor("document.querySelector('.crop-layer')", '裁切弹窗');
  await waitFor(
    "document.querySelector('.crop-card .btn--primary') && !document.querySelector('.crop-card .btn--primary').disabled",
    '裁切弹窗可用',
  );
  const frameBox = await evaluate(
    "const r = document.querySelector('.crop-frame').getBoundingClientRect(); return Math.round(r.width / r.height * 100) / 100;",
  );
  check(Math.abs(frameBox - 4 / 3) < 0.05, `裁切框是 4:3（${frameBox}）`);
  await evaluate("document.querySelector('.crop-card .btn--primary').click(); return true;");
  await delay(1600);
  const preview = await evaluate("return document.querySelector('.image-preview')?.src.slice(0, 22) ?? 'none';");
  check(preview.startsWith('data:image/jpeg'), `裁切后写回预览：${preview}`);

  // 采购清单：入口在「我的」，添加、勾选沉降、刷新保持、删除
  await go('/me');
  const hasShopEntry = await evaluate(
    "return [...document.querySelectorAll('.link-list button')].some((b) => b.textContent.includes('采购清单'));",
  );
  check(hasShopEntry, '采购清单入口在「我的」页');
  await go('/admin/shopping');
  await waitFor("document.querySelector('.shop-add input')", '采购清单');
  for (const text of ['鸡蛋', '小葱']) {
    await evaluate(`(() => {
      const el = document.querySelector('.shop-add input');
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(el, '${text}');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await evaluate("document.querySelector('.shop-add button').click(); return true;");
    await delay(700);
  }
  const shopCount = await evaluate("return document.querySelectorAll('.shop-list .shop-row').length;");
  check(shopCount === 2, `清单里加了两条：${shopCount}`);

  await evaluate("document.querySelectorAll('.shop-row .shop-check')[1].click(); return true;");
  await delay(900);
  const doneCount = await evaluate("return document.querySelectorAll('.shop-done .shop-row').length;");
  check(doneCount === 1, `勾掉的一条沉到已完成：${doneCount}`);

  await evaluate("document.querySelectorAll('.shop-row .shop-check')[1].click(); return true;");
  await delay(900);
  const backCount = await evaluate("return document.querySelectorAll('.shop-done .shop-row').length;");
  check(backCount === 0, '取消勾选能回到待办');

  await evaluate("document.querySelector('.shop-row .shop-delete').click(); return true;");
  await delay(600);
  await go('/admin/shopping');
  const kept = await evaluate("return document.querySelectorAll('.shop-list .shop-row').length;");
  check(kept === 1, `刷新后还留着：${kept}`);

  // 菜谱分类筛选（8.3）
  await go('/admin/recipes');
  await waitFor("document.querySelector('.chips .chip')", '菜谱分类筛选');
  await evaluate(`
    const chip = [...document.querySelectorAll('.chips .chip')].find((c) => c.textContent.trim() === '日料');
    chip.click(); return true;
  `);
  await delay(800);
  const rowsJp = await evaluate("return document.querySelectorAll('.admin-row').length;");
  const noJp = await evaluate("return document.querySelector('.status-block')?.textContent ?? '';");
  check(rowsJp === 0 && noJp.includes('没有匹配'), `按「日料」筛菜谱：${rowsJp} 条 / ${noJp.trim().slice(0, 16)}`);

  // 隐藏分类（7.5）
  await go('/admin/categories');
  await waitFor("document.querySelector('.category-row')", '分类管理');
  await evaluate(`
    const row = [...document.querySelectorAll('.category-row')].find((r) => r.querySelector('input[aria-label="分类名"]').value === '主食');
    row.querySelector('input[type=checkbox]').click();
    [...row.querySelectorAll('button')].find((b) => b.textContent.trim() === '保存').click();
    return true;
  `);
  await delay(900);
  await go('/');
  await waitFor("document.querySelector('.category-chips .chip')", '菜单分类栏');
  const chipNames = await evaluate("return [...document.querySelectorAll('.category-chips .chip')].map((c) => c.textContent.trim());");
  check(!chipNames.includes('主食'), '隐藏「主食」后访客分类栏不再出现');

  // 只读降级（5.4）
  await send('Page.navigate', { url: `${base}/?debug=nosession&backend=local` }, sessionId);
  await delay(1000);
  const hasBrowse = await evaluate("return [...document.querySelectorAll('button')].some((b) => b.textContent.includes('先只读浏览'));");
  check(hasBrowse, '会话失败时提供「先只读浏览」入口');
  await evaluate(`
    [...document.querySelectorAll('button')].find((b) => b.textContent.includes('先只读浏览')).click();
    return true;
  `);
  await delay(900);
  const noticeText = await evaluate("return document.querySelector('.notice')?.textContent ?? '';");
  const favDisabled = await evaluate("return Boolean(document.querySelector('.card .fav')?.disabled);");
  check(noticeText.includes('只读') && favDisabled, '只读模式下收藏按钮被禁用');

  console.log(`\n全部通过：${passed} 项检查`);
  await send('Target.closeTarget', { targetId });
  ws.close();
  chrome.kill('SIGKILL');
  process.exit(0);
} catch (error) {
  console.error(`\n失败：${error.message}`);
  chrome.kill('SIGKILL');
  process.exit(1);
}
