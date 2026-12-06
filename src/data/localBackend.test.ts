import assert from 'node:assert/strict';
import test from 'node:test';
import { BackendError } from './backend.ts';
import { LocalBackend, MemoryStore } from './localBackend.ts';

const ADMIN = { email: 'admin@home.local', password: 'home123' };

function setup(start = new Date('2026-12-02T04:00:00Z')) {
  let current = start;
  const backend = new LocalBackend({ store: new MemoryStore(), now: () => current });
  return {
    backend,
    travelTo(date: Date) {
      current = date;
    },
  };
}

test('收藏可以来回切换，重复操作只留一条', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  const dish = (await backend.listDishes({})).items[0];
  assert.equal(await backend.toggleFavorite(dish.id), true);
  assert.equal(await backend.toggleFavorite(dish.id), false);
  await backend.toggleFavorite(dish.id);
  const favorites = await backend.listFavorites();
  assert.equal(favorites.length, 1);
  assert.equal(favorites[0].id, dish.id);
});

test('改评分不增加人数，只更新平均分', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  const dish = (await backend.listDishes({})).items[0];
  await backend.rateDish(dish.id, 5);
  let view = await backend.getDish(dish.id);
  assert.equal(view?.ratingCount, 1);
  assert.equal(view?.avgScore, 5);
  await backend.rateDish(dish.id, 3);
  view = await backend.getDish(dish.id);
  assert.equal(view?.ratingCount, 1);
  assert.equal(view?.avgScore, 3);
  assert.equal(view?.myScore, 3);
});

test('评分超出 1–5 被拒绝', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  const dish = (await backend.listDishes({})).items[0];
  await assert.rejects(() => backend.rateDish(dish.id, 6), /1 到 5 星/);
});

test('同一天同一道菜只能许愿一次', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  const dish = (await backend.listDishes({})).items[0];
  await backend.createWish({ dishId: dish.id });
  await assert.rejects(
    () => backend.createWish({ dishId: dish.id }),
    (error: unknown) => error instanceof BackendError && error.code === 'duplicate-wish',
  );
});

test('第二天可以再次许愿同一道菜', async () => {
  const { backend, travelTo } = setup();
  await backend.signInAnonymous();
  const dish = (await backend.listDishes({})).items[0];
  await backend.createWish({ dishId: dish.id });
  travelTo(new Date('2026-12-03T04:00:00Z'));
  const wish = await backend.createWish({ dishId: dish.id });
  assert.equal(wish.wishDate, '2026-12-03');
});

test('自由文本许愿不去重', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  await backend.createWish({ freeText: '想吃火锅' });
  await backend.createWish({ freeText: '想吃火锅' });
  const wishes = await backend.listWishes('all');
  assert.equal(wishes.length, 2);
});

test('愿望单按时间倒序', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  await backend.createWish({ freeText: '第一' });
  await backend.createWish({ freeText: '第二' });
  const wishes = await backend.listWishes('all');
  assert.equal(wishes[0].freeText, '第二');
});

test('访客读菜谱被拒绝，且拿不到任何标题', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  await assert.rejects(
    () => backend.listRecipes(),
    (error: unknown) => error instanceof BackendError && error.code === 'forbidden',
  );
});

test('菜谱缺步骤不能保存', async () => {
  const { backend } = setup();
  await backend.signInAdmin(ADMIN.email, ADMIN.password);
  await assert.rejects(
    () =>
      backend.saveRecipe({
        title: '测试菜',
        categoryId: null,
        description: '',
        notes: '',
        dishId: null,
        ingredients: [{ name: '盐', amount: '少许' }],
        steps: ['   '],
      }),
    /至少需要一步做法/,
  );
});

test('菜谱可以按食材搜索', async () => {
  const { backend } = setup();
  await backend.signInAdmin(ADMIN.email, ADMIN.password);
  const hits = await backend.listRecipes({ search: '鲈鱼' });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].title, '清蒸鲈鱼');
  assert.deepEqual(hits[0].steps.length, 4);
});

test('删除菜品会级联清掉愿望、评分与收藏', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  const dish = (await backend.listDishes({})).items[0];
  await backend.createWish({ dishId: dish.id });
  await backend.rateDish(dish.id, 4);
  await backend.toggleFavorite(dish.id);
  await backend.signInAdmin(ADMIN.email, ADMIN.password);
  await backend.deleteDish(dish.id);
  assert.equal(await backend.getDish(dish.id), null);
  assert.equal((await backend.listWishes('all')).length, 0);
});

test('管理员新增的菜访客立刻能搜到，且没有价格字段', async () => {
  const { backend } = setup();
  await backend.signInAdmin(ADMIN.email, ADMIN.password);
  await backend.saveDish({
    name: '糖醋排骨',
    categoryId: 'cat-meat',
    description: '酸甜口的硬菜',
    pinned: false,
    sort: 0,
  });
  await backend.signOut();
  await backend.signInAnonymous();
  const page = await backend.listDishes({ search: '糖醋' });
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].name, '糖醋排骨');
  assert.equal('price' in page.items[0], false);
});

test('分页按 24 条推进且不重复', async () => {
  const { backend } = setup();
  const first = await backend.listDishes({ limit: 5 });
  assert.equal(first.items.length, 5);
  const second = await backend.listDishes({ limit: 5, cursor: first.next });
  assert.equal(second.items.length, 5);
  const overlap = second.items.filter((item) => first.items.some((prev) => prev.id === item.id));
  assert.equal(overlap.length, 0);
});

test('刷新后收藏仍在（localStorage 持久化）', async () => {
  const store = new MemoryStore();
  const first = new LocalBackend({ store, now: () => new Date('2026-12-02T04:00:00Z') });
  await first.signInAnonymous();
  const dish = (await first.listDishes({})).items[0];
  await first.toggleFavorite(dish.id);
  const second = new LocalBackend({ store, now: () => new Date('2026-12-02T04:05:00Z') });
  const favorites = await second.listFavorites();
  assert.equal(favorites.length, 1);
  assert.equal(favorites[0].id, dish.id);
});

test('愿望墙是公共的：换一个访客也能看到上一个人的愿望', async () => {
  const store = new MemoryStore();
  const first = new LocalBackend({ store, now: () => new Date('2026-12-02T04:00:00Z') });
  await first.signInAnonymous();
  const wish = await first.createWish({ freeText: '酸菜鱼' });
  const second = new LocalBackend({ store, now: () => new Date('2026-12-02T04:05:00Z') });
  await second.signOut();
  await second.signInAnonymous();
  const visible = await second.listWishes('all');
  assert.ok(visible.some((w) => w.id === wish.id));
});

test('愿望公开，但收藏仍然只有自己看得到', async () => {
  const store = new MemoryStore();
  const first = new LocalBackend({ store, now: () => new Date('2026-12-02T04:00:00Z') });
  await first.signInAnonymous();
  const dish = (await first.listDishes({})).items[0];
  await first.toggleFavorite(dish.id);
  const second = new LocalBackend({ store, now: () => new Date('2026-12-02T04:05:00Z') });
  await second.signOut();
  await second.signInAnonymous();
  assert.equal((await second.listFavorites()).length, 0);
});

test('收藏也只有自己看得到', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  const dish = (await backend.listDishes({})).items[0];
  await backend.toggleFavorite(dish.id);
  assert.equal((await backend.listFavorites()).length, 1);
  await backend.signOut();
  await backend.signInAnonymous();
  assert.equal((await backend.listFavorites()).length, 0);
});

test('评论：谁都能看到别人的评论，按时间倒序', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  const dishes = (await backend.listDishes({})).items;
  const dish = dishes.find((d) => d.id === 'dish-01') ?? dishes[0];
  const seeded = await backend.listComments(dish.id);
  assert.ok(seeded.length >= 1);
  const fresh = await backend.addComment(dish.id, '  今天有点咸  ');
  assert.equal(fresh.body, '今天有点咸');
  const list = await backend.listComments(dish.id);
  assert.equal(list[0].id, fresh.id);
  assert.ok(list.every((c, i) => i === 0 || c.createdAt <= list[i - 1].createdAt));
  await backend.signOut();
  await backend.signInAnonymous();
  const others = await backend.listComments(dish.id);
  assert.equal(others[0].id, fresh.id);
});

test('评论：同一人可以对同一道菜写多条，不合并', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  const dish = (await backend.listDishes({})).items[0];
  const before = (await backend.listComments(dish.id)).length;
  await backend.addComment(dish.id, '第一条');
  await backend.addComment(dish.id, '第二条');
  await backend.addComment(dish.id, '第三条');
  const after = await backend.listComments(dish.id);
  assert.equal(after.length, before + 3);
});

test('评论：空内容、超过 120 字会被拒绝', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  const dish = (await backend.listDishes({})).items[0];
  await assert.rejects(() => backend.addComment(dish.id, '   '), (error: unknown) => error instanceof BackendError && error.code === 'validation');
  await assert.rejects(() => backend.addComment(dish.id, '字'.repeat(121)), (error: unknown) => error instanceof BackendError && error.code === 'validation');
  await assert.doesNotReject(() => backend.addComment(dish.id, '字'.repeat(120)));
});

test('评论：只能删自己的，管理员能删任意', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  const dish = (await backend.listDishes({})).items[0];
  const mine = await backend.addComment(dish.id, '我写的');
  const seeded = (await backend.listComments(dish.id)).find((c) => c.userId !== mine.userId);
  assert.ok(seeded);

  await assert.rejects(
    () => backend.deleteComment(seeded!.id),
    (error: unknown) => error instanceof BackendError && error.code === 'forbidden',
  );

  await backend.signInAdmin(ADMIN.email, ADMIN.password);
  await backend.deleteComment(seeded!.id);
  assert.ok(!(await backend.listComments(dish.id)).some((c) => c.id === seeded!.id));

  await backend.signOut();
  await backend.signInAnonymous();
  await assert.rejects(
    () => backend.deleteComment(mine.id),
    (error: unknown) => error instanceof BackendError && error.code === 'forbidden',
  );
});

test('可以改自己的名字，刷新后还在', async () => {
  const store = new MemoryStore();
  const backend = new LocalBackend({ store });
  await backend.signInAnonymous();
  const updated = await backend.updateProfile({ nickname: '  小宝  ' });
  assert.equal(updated.nickname, '小宝');
  const reloaded = new LocalBackend({ store });
  assert.equal((await reloaded.session())?.nickname, '小宝');
  await assert.rejects(() => backend.updateProfile({ nickname: '   ' }), /名字不能为空/);
  await assert.rejects(() => backend.updateProfile({ nickname: '一二三四五六七八九十一二三四五六七' }), /最多 16 个字/);
});

test('可以换头像，也可以清掉', async () => {
  const backend = new LocalBackend({ store: new MemoryStore() });
  await backend.signInAnonymous();
  const url = 'data:image/jpeg;base64,AAAA';
  const withAvatar = await backend.updateProfile({ avatarUrl: url });
  assert.equal(withAvatar.avatarUrl, url);
  const cleared = await backend.updateProfile({ avatarUrl: '' });
  assert.equal(cleared.avatarUrl, undefined);
});

test('支持设置：默认返回种子里的两张收款码', async () => {
  const backend = new LocalBackend({ store: new MemoryStore() });
  const settings = await backend.getSupportSettings();
  assert.ok(settings.wechatQrUrl);
  assert.ok(settings.alipayQrUrl);
});

test('支持设置：管理员改完能读回，空字符串会被清掉', async () => {
  const backend = new LocalBackend({ store: new MemoryStore() });
  await backend.signInAdmin('admin@home.local', 'home123');
  const next = await backend.saveSupportSettings({
    wechatQrUrl: 'data:image/png;base64,aaaa',
    alipayQrUrl: '',
    note: ' 谢谢 ',
  });
  assert.equal(next.wechatQrUrl, 'data:image/png;base64,aaaa');
  assert.equal(next.alipayQrUrl, undefined);
  assert.equal(next.note, '谢谢');
  const again = await backend.getSupportSettings();
  assert.equal(again.wechatQrUrl, 'data:image/png;base64,aaaa');
});

test('支持设置：访客不能保存', async () => {
  const backend = new LocalBackend({ store: new MemoryStore() });
  await backend.signInAnonymous();
  await assert.rejects(
    () => backend.saveSupportSettings({ note: 'hi' }),
    (error: unknown) => error instanceof BackendError && error.code === 'forbidden',
  );
});

test('采购清单只有管理员能读写，空内容不新增', async () => {
  const { backend } = setup();
  await backend.signInAnonymous();
  await assert.rejects(() => backend.listShopping(), (error: Error) => error instanceof BackendError);
  await assert.rejects(() => backend.addShopping('鸡蛋'), (error: Error) => error instanceof BackendError);

  await backend.signInAdmin(ADMIN.email, ADMIN.password);
  const item = await backend.addShopping('  鸡蛋  ');
  assert.equal(item.text, '鸡蛋');
  await assert.rejects(
    () => backend.addShopping('   '),
    (error: Error) => error instanceof BackendError && error.message.includes('写点什么'),
  );
});

test('勾选后沉底，取消后回到最上面', async () => {
  const { backend, travelTo } = setup();
  await backend.signInAdmin(ADMIN.email, ADMIN.password);
  const first = await backend.addShopping('鸡蛋');
  const second = await backend.addShopping('小葱');

  travelTo(new Date('2026-12-02T05:00:00Z'));
  await backend.updateShopping(first.id, { done: true });
  let list = await backend.listShopping();
  assert.deepEqual(list.map((item) => item.text), ['小葱', '鸡蛋']);
  assert.equal(list[1].done, true);
  assert.ok(list[1].doneAt);

  await backend.updateShopping(first.id, { done: false });
  list = await backend.listShopping();
  assert.equal(list[0].id, first.id);
  assert.equal(list[1].id, second.id);
});

test('删除立刻生效，其他条目顺序不变', async () => {
  const { backend } = setup();
  await backend.signInAdmin(ADMIN.email, ADMIN.password);
  const a = await backend.addShopping('A');
  await backend.addShopping('B');
  await backend.addShopping('C');

  await backend.deleteShopping(a.id);
  assert.deepEqual((await backend.listShopping()).map((item) => item.text), ['B', 'C']);
});

test('采购清单可以改字，但不能改成空白', async () => {
  const { backend } = setup();
  await backend.signInAdmin(ADMIN.email, ADMIN.password);
  const item = await backend.addShopping('鸡旦');
  await backend.updateShopping(item.id, { text: '鸡蛋' });
  assert.equal((await backend.listShopping())[0].text, '鸡蛋');
  await assert.rejects(
    () => backend.updateShopping(item.id, { text: '   ' }),
    (error: Error) => error instanceof BackendError,
  );
});
