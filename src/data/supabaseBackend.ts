import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { BackendError, type CategoryInput, type MenuBackend, type RecipeQuery } from './backend.ts';
import {
  COMMENT_MAX_LENGTH,
  PAGE_SIZE,
  SHOPPING_TEXT_MAX,
  type Category,
  type Comment,
  type Dish,
  type DishInput,
  type DishPage,
  type DishQuery,
  type DishView,
  type ID,
  type ProfileInput,
  type Recipe,
  type RecipeInput,
  type Role,
  type Session,
  type ShoppingItem,
  type ShoppingPatch,
  type SupportSettings,
  type Wish,
  type WishInput,
  type WishStatus,
} from './types.ts';

type Row = Record<string, unknown>;

const IMAGE_BUCKET = 'dish-images';

function fail(error: { code?: string; message: string; details?: string | null } | null): never {
  const message = error?.message ?? '网络开小差了，稍后再试';
  const code = error?.code ?? '';
  if (code === '23505') throw new BackendError('今天已经点过这道菜了，明天再来', 'duplicate-wish');
  if (code === '23514' || code === '23502') throw new BackendError('内容不合要求，检查一下再试', 'validation');
  if (code === '42501') throw new BackendError('没有权限做这件事', 'forbidden');
  if (code === 'PGRST116') throw new BackendError('没找到', 'not-found');
  if (/duplicate key/i.test(message)) throw new BackendError('今天已经点过这道菜了，明天再来', 'duplicate-wish');
  if (/permission denied|row-level security/i.test(message)) {
    throw new BackendError('没有权限做这件事', 'forbidden');
  }
  throw new BackendError(message, 'validation');
}

function clean(value: string | undefined | null): string {
  return (value ?? '').trim();
}

function toDish(row: Row): Dish {
  return {
    id: String(row.id),
    name: String(row.name),
    categoryId: String(row.category_id),
    description: String(row.description ?? ''),
    imageUrl: (row.image_url as string | null) ?? undefined,
    pinned: Boolean(row.pinned),
    sort: Number(row.sort ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function toWish(row: Row): Wish {
  const dish = row.dishes as { name?: string } | null | undefined;
  return {
    id: String(row.id),
    userId: String(row.user_id),
    nickname: String(row.nickname ?? '家里人'),
    dishId: (row.dish_id as string | null) ?? null,
    dishName: dish?.name ?? null,
    freeText: (row.free_text as string | null) ?? null,
    wishDate: String(row.wish_date),
    status: row.status === 'done' ? 'done' : 'open',
    createdAt: String(row.created_at),
  };
}

function toRecipe(row: Row): Recipe {
  return {
    id: String(row.id),
    title: String(row.title),
    categoryId: (row.category_id as string | null) ?? null,
    description: String(row.description ?? ''),
    notes: String(row.notes ?? ''),
    dishId: (row.dish_id as string | null) ?? null,
    ingredients: Array.isArray(row.ingredients) ? (row.ingredients as Recipe['ingredients']) : [],
    steps: Array.isArray(row.steps) ? (row.steps as string[]) : [],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

interface Stat {
  avgScore: number | null;
  ratingCount: number;
  wishCount: number;
  lastWishedAt: string | null;
}

export class SupabaseBackend implements MenuBackend {
  readonly mode = 'supabase' as const;
  private readonly client: SupabaseClient;
  private readonly url: string;
  private sessionCache: { value: Session | null; at: number } | null = null;
  private categoryCache: { value: Category[]; at: number } | null = null;
  private anonymousPending: Promise<Session> | null = null;
  private inflight: Map<string, Promise<unknown>> | null = null;
  // 菜品统计与「我的收藏/评分」都是小表，整表拉一次缓存起来，
  // 这样列表接口只需要一轮网络（三个请求并发），而不是串行等三次。
  private statsCache = new Map<ID, Stat>();
  private statsAt = 0;
  private statsPending: Promise<void> | null = null;
  private mineCache: { userId: ID; fav: Set<ID>; scores: Map<ID, number> } | null = null;
  private mineAt = 0;
  private minePending: Promise<void> | null = null;

  constructor(url: string, anonKey: string) {
    this.url = url;
    this.client = createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }

  // ---------- 会话 ----------

  private async sessionOf(): Promise<Session | null> {
    const now = Date.now();
    if (this.sessionCache && now - this.sessionCache.at < 30_000) return this.sessionCache.value;
    const { data, error } = await this.client.auth.getSession();
    if (error) fail(error);
    const user = data.session?.user;
    if (!user) return null;
    const { data: profile } = await this.client
      .from('profiles')
      .select('nickname, role, avatar_url')
      .eq('id', user.id)
      .maybeSingle();
    const session: Session = {
      userId: user.id,
      nickname: clean(profile?.nickname) || '家人',
      role: ((profile?.role as Role | undefined) ?? 'guest') as Role,
      anonymous: Boolean(user.is_anonymous),
      avatarUrl: (profile?.avatar_url as string | null) ?? undefined,
    };
    this.sessionCache = { value: session, at: Date.now() };
    return session;
  }

  async session(): Promise<Session | null> {
    return this.sessionOf();
  }

  async signInAnonymous(): Promise<Session> {
    if (this.anonymousPending) return this.anonymousPending;
    // 双保险：即使 StrictMode 或模块被重复求值产生了第二个实例，
    // 也不要在同一时刻创建多个匿名账号。
    const shared = globalThis as unknown as Record<string, Promise<Session> | undefined>;
    const key = `__anonPending:${this.url}`;
    const existing = shared[key];
    if (existing) return existing;
    this.anonymousPending = this.doSignInAnonymous().finally(() => {
      this.anonymousPending = null;
      shared[key] = undefined;
    });
    shared[key] = this.anonymousPending;
    return this.anonymousPending;
  }

  /** 把同名的并发请求合成一次，避免 StrictMode 重复挂载造成的三份重复请求。 */
  private once<T>(key: string, run: () => Promise<T>): Promise<T> {
    const map = (this.inflight ??= new Map());
    const hit = map.get(key) as Promise<T> | undefined;
    if (hit) return hit;
    const pending = run().finally(() => map.delete(key));
    map.set(key, pending);
    return pending;
  }

  private async doSignInAnonymous(): Promise<Session> {
    const existing = await this.sessionOf();
    if (existing) return existing;
    const { error } = await this.client.auth.signInAnonymously();
    if (error) fail(error);
    this.sessionCache = null;
    const session = await this.sessionOf();
    if (!session) throw new BackendError('登录失败，请再试一次', 'auth');
    return session;
  }

  async signInAdmin(email: string, password: string): Promise<Session> {
    const { error } = await this.client.auth.signInWithPassword({ email: clean(email), password });
    if (error) throw new BackendError('邮箱或密码不对', 'auth');
    this.sessionCache = null;
    const session = await this.sessionOf();
    if (!session || session.role !== 'admin') {
      await this.client.auth.signOut();
      throw new BackendError('这个账号不是主理人', 'forbidden');
    }
    return session;
  }

  async signOut(): Promise<void> {
    this.sessionCache = null;
    await this.client.auth.signOut();
  }

  async updateProfile(input: ProfileInput): Promise<Session> {
    const session = await this.sessionOf();
    if (!session) throw new BackendError('请先登录', 'auth');
    const patch: Row = {};
    if (input.nickname !== undefined) {
      const nickname = clean(input.nickname);
      if (!nickname) throw new BackendError('名字不能为空', 'validation');
      if (nickname.length > 16) throw new BackendError('名字最多 16 个字', 'validation');
      patch.nickname = nickname;
    }
    if (input.avatarUrl !== undefined) patch.avatar_url = clean(input.avatarUrl) || null;
    if (Object.keys(patch).length > 0) {
      const { error } = await this.client.from('profiles').update(patch).eq('id', session.userId);
      if (error) fail(error);
    }
    this.sessionCache = null;
    const next = await this.sessionOf();
    if (!next) throw new BackendError('请先登录', 'auth');
    return next;
  }

  // ---------- 分类 ----------

  async listCategories(includeHidden = false): Promise<Category[]> {
    const now = Date.now();
    if (!includeHidden && this.categoryCache && now - this.categoryCache.at < 60_000) {
      return this.categoryCache.value;
    }
    const { data, error } = await this.client.from('categories').select('*').order('sort');
    if (error) fail(error);
    const all = (data ?? [])
      .map((row) => ({
        id: String(row.id),
        name: String(row.name),
        sort: Number(row.sort ?? 0),
        hidden: Boolean(row.hidden),
      }))
      .filter((category) => includeHidden || !category.hidden);
    if (!includeHidden) this.categoryCache = { value: all, at: Date.now() };
    return all;
  }

  async saveCategory(input: CategoryInput): Promise<Category> {
    this.categoryCache = null;
    const payload = { name: clean(input.name), sort: input.sort, hidden: input.hidden };
    if (input.id) {
      const { data, error } = await this.client
        .from('categories')
        .update(payload)
        .eq('id', input.id)
        .select('*')
        .single();
      if (error) fail(error);
      return { id: String(data.id), name: String(data.name), sort: Number(data.sort), hidden: Boolean(data.hidden) };
    }
    const { data, error } = await this.client.from('categories').insert(payload).select('*').single();
    if (error) fail(error);
    return { id: String(data.id), name: String(data.name), sort: Number(data.sort), hidden: Boolean(data.hidden) };
  }

  // ---------- 菜品 ----------

  private async ensureStats(): Promise<void> {
    if (Date.now() - this.statsAt < 20_000) return;
    if (this.statsPending) return this.statsPending;
    this.statsPending = (async () => {
      const { data, error } = await this.client.from('dish_stats').select('*');
      if (error) fail(error);
      this.statsCache.clear();
      for (const row of data ?? []) {
        this.statsCache.set(String(row.id), {
          avgScore: row.avg_score === null ? null : Number(row.avg_score),
          ratingCount: Number(row.rating_count ?? 0),
          wishCount: Number(row.wish_count ?? 0),
          lastWishedAt: (row.last_wished_at as string | null) ?? null,
        });
      }
      this.statsAt = Date.now();
    })().finally(() => {
      this.statsPending = null;
    });
    return this.statsPending;
  }

  private invalidateStats(): void {
    this.statsAt = 0;
  }

  private async statsFor(ids: ID[]): Promise<Map<ID, Stat>> {
    const map = new Map<ID, Stat>();
    if (ids.length === 0) return map;
    await this.ensureStats();
    for (const id of ids) {
      const hit = this.statsCache.get(id);
      if (hit) map.set(id, hit);
    }
    return map;
  }

  private async ensureMine(): Promise<void> {
    const session = await this.sessionOf();
    if (!session) return;
    if (this.mineCache?.userId === session.userId && Date.now() - this.mineAt < 20_000) return;
    if (this.minePending) return this.minePending;
    this.minePending = (async () => {
      const [{ data: favorites, error: favError }, { data: ratings, error: rateError }] = await Promise.all([
        this.client.from('favorites').select('dish_id').eq('user_id', session.userId),
        this.client.from('ratings').select('dish_id, score').eq('user_id', session.userId),
      ]);
      if (favError) fail(favError);
      if (rateError) fail(rateError);
      const fav = new Set<ID>();
      const scores = new Map<ID, number>();
      for (const row of favorites ?? []) fav.add(String(row.dish_id));
      for (const row of ratings ?? []) scores.set(String(row.dish_id), Number(row.score));
      this.mineCache = { userId: session.userId, fav, scores };
      this.mineAt = Date.now();
    })().finally(() => {
      this.minePending = null;
    });
    return this.minePending;
  }

  private async mineFor(ids: ID[]): Promise<{ fav: Set<ID>; scores: Map<ID, number> }> {
    const fav = new Set<ID>();
    const scores = new Map<ID, number>();
    if (ids.length === 0) return { fav, scores };
    await this.ensureMine();
    const mine = this.mineCache;
    if (!mine) return { fav, scores };
    for (const id of ids) {
      if (mine.fav.has(id)) fav.add(id);
      const score = mine.scores.get(id);
      if (score !== undefined) scores.set(id, score);
    }
    return { fav, scores };
  }

  async listDishes(query: DishQuery): Promise<DishPage> {
    const key = `dishes:${query.categoryId ?? ''}:${query.search ?? ''}:${query.cursor ?? ''}:${query.limit ?? PAGE_SIZE}`;
    return this.once(key, () => this.queryDishes(query));
  }

  private async queryDishes(query: DishQuery): Promise<DishPage> {
    const limit = query.limit ?? PAGE_SIZE;
    const offset = query.cursor ? Number(query.cursor) : 0;
    let builder = this.client
      .from('dishes')
      .select('*, categories(name)', { count: 'exact' })
      .order('pinned', { ascending: false })
      .order('sort', { ascending: true })
      .order('updated_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (query.categoryId) builder = builder.eq('category_id', query.categoryId);
    if (query.search) {
      const q = query.search.trim();
      if (q) {
        const { data: cats } = await this.client.from('categories').select('id').ilike('name', `%${q}%`);
        const catIds = (cats ?? []).map((row) => String(row.id));
        const parts = [`name.ilike.%${q}%`, `description.ilike.%${q}%`];
        if (catIds.length > 0) parts.push(`category_id.in.(${catIds.join(',')})`);
        builder = builder.or(parts.join(','));
      }
    }

    // 统计与「我的收藏/评分」跟菜品列表并发拉取：首屏少等一轮网络。
    const [{ data, error, count }] = await Promise.all([builder, this.ensureStats(), this.ensureMine()]);
    if (error) fail(error);
    const rows = (data ?? []) as Row[];
    const ids = rows.map((row) => String(row.id));
    const [stats, mine] = await Promise.all([this.statsFor(ids), this.mineFor(ids)]);

    const items: DishView[] = rows.map((row) => {
      const dish = toDish(row);
      const categoryName = (row.categories as { name?: string } | null)?.name ?? '';
      const stat = stats.get(dish.id);
      return {
        ...dish,
        categoryName,
        avgScore: stat?.avgScore ?? null,
        ratingCount: stat?.ratingCount ?? 0,
        favorite: mine.fav.has(dish.id),
        myScore: mine.scores.get(dish.id) ?? null,
        wishCount: stat?.wishCount ?? 0,
        lastWishedAt: stat?.lastWishedAt ?? null,
      };
    });
    const total = count ?? items.length;
    const next = offset + items.length < total ? String(offset + items.length) : null;
    return { items, next };
  }

  async getDish(id: ID): Promise<DishView | null> {
    const [{ data, error }] = await Promise.all([
      this.client.from('dishes').select('*, categories(name)').eq('id', id).maybeSingle(),
      this.ensureStats(),
      this.ensureMine(),
    ]);
    if (error) fail(error);
    if (!data) return null;
    const row = data as Row;
    const dish = toDish(row);
    const [stats, mine] = await Promise.all([this.statsFor([dish.id]), this.mineFor([dish.id])]);
    const stat = stats.get(dish.id);
    return {
      ...dish,
      categoryName: (row.categories as { name?: string } | null)?.name ?? '',
      avgScore: stat?.avgScore ?? null,
      ratingCount: stat?.ratingCount ?? 0,
      favorite: mine.fav.has(dish.id),
      myScore: mine.scores.get(dish.id) ?? null,
      wishCount: stat?.wishCount ?? 0,
      lastWishedAt: stat?.lastWishedAt ?? null,
    };
  }

  async saveDish(input: DishInput & { id?: ID }): Promise<Dish> {
    const payload = {
      name: clean(input.name),
      category_id: input.categoryId,
      description: clean(input.description),
      image_url: clean(input.imageUrl) || null,
      pinned: input.pinned,
      sort: input.sort,
    };
    if (input.id) {
      const { data, error } = await this.client.from('dishes').update(payload).eq('id', input.id).select('*').single();
      if (error) fail(error);
      this.invalidateStats();
      return toDish(data as Row);
    }
    const { data, error } = await this.client.from('dishes').insert(payload).select('*').single();
    if (error) fail(error);
    this.invalidateStats();
    return toDish(data as Row);
  }

  async deleteDish(id: ID): Promise<void> {
    const { error } = await this.client.from('dishes').delete().eq('id', id);
    if (error) fail(error);
    this.invalidateStats();
  }

  async toggleFavorite(dishId: ID): Promise<boolean> {
    const session = await this.sessionOf();
    if (!session) throw new BackendError('请先登录', 'auth');
    // 必须带 user_id：管理员能读到全家的收藏，只按 dish_id 过滤会因为
    // 多行而 maybeSingle 报错，进而在 insert 时撞唯一约束（误报成「今天已经点过」）。
    const { data: existing, error: readError } = await this.client
      .from('favorites')
      .select('dish_id')
      .eq('dish_id', dishId)
      .eq('user_id', session.userId)
      .maybeSingle();
    if (readError) fail(readError);
    if (existing) {
      const { error } = await this.client.from('favorites').delete().eq('dish_id', dishId).eq('user_id', session.userId);
      if (error) fail(error);
      this.mineCache?.fav.delete(dishId);
      this.mineAt = 0;
      return false;
    }
    const { error } = await this.client.from('favorites').insert({ dish_id: dishId, user_id: session.userId });
    if (error) {
      // 并发或缓存过期时可能已经收藏过，视为成功而不是报错
      if ((error as { code?: string }).code === '23505') {
        this.mineCache?.fav.add(dishId);
        this.mineAt = 0;
        return true;
      }
      fail(error);
    }
    this.mineCache?.fav.add(dishId);
    this.mineAt = 0;
    return true;
  }

  async listFavorites(): Promise<DishView[]> {
    const session = await this.sessionOf();
    if (!session) return [];
    const { data, error } = await this.client
      .from('favorites')
      .select('dish_id, dishes(*, categories(name))')
      .eq('user_id', session.userId)
      .order('created_at', { ascending: false });
    if (error) fail(error);
    const rows = (data ?? []) as Row[];
    const seen = new Set<string>();
    const dishes: Row[] = [];
    for (const row of rows) {
      const dish = row.dishes as Row | null;
      if (!dish) continue;
      const id = String(dish.id);
      if (seen.has(id)) continue;
      seen.add(id);
      dishes.push(dish);
    }
    const ids = dishes.map((row) => String(row.id));
    const [stats, mine] = await Promise.all([this.statsFor(ids), this.mineFor(ids)]);
    return dishes.map((row) => {
      const dish = toDish(row);
      const stat = stats.get(dish.id);
      return {
        ...dish,
        categoryName: (row.categories as { name?: string } | null)?.name ?? '',
        avgScore: stat?.avgScore ?? null,
        ratingCount: stat?.ratingCount ?? 0,
        favorite: mine.fav.has(dish.id),
        myScore: mine.scores.get(dish.id) ?? null,
        wishCount: stat?.wishCount ?? 0,
        lastWishedAt: stat?.lastWishedAt ?? null,
      };
    });
  }

  async rateDish(dishId: ID, score: number): Promise<void> {
    const session = await this.sessionOf();
    if (!session) throw new BackendError('请先登录', 'auth');
    const value = Math.round(score);
    if (!Number.isFinite(value) || value < 1 || value > 5) throw new BackendError('评分要在 1 到 5 星之间', 'validation');
    const { error } = await this.client
      .from('ratings')
      .upsert({ dish_id: dishId, user_id: session.userId, score: value }, { onConflict: 'dish_id,user_id' });
    if (error) fail(error);
    if (this.mineCache) this.mineCache.scores.set(dishId, value);
    this.invalidateStats();
  }

  // ---------- 愿望 ----------

  async listWishes(status: WishStatus | 'all'): Promise<Wish[]> {
    const session = await this.sessionOf();
    if (!session) return [];
    // 愿望墙是公共的：所有人都能看到所有人的许愿（RLS 的 wishes_read 已放行 authenticated）。
    let builder = this.client.from('wishes').select('*, dishes(name)').order('created_at', { ascending: false });
    if (status !== 'all') builder = builder.eq('status', status);
    const { data, error } = await builder;
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(toWish);
  }

  async createWish(input: WishInput): Promise<Wish> {
    const session = await this.sessionOf();
    if (!session) throw new BackendError('请先登录', 'auth');
    const payload: Row = {
      user_id: session.userId,
      nickname: session.nickname.slice(0, 16) || '家里人',
    };
    if (input.dishId) payload.dish_id = input.dishId;
    else {
      const text = clean(input.freeText);
      if (!text) throw new BackendError('写点什么再许愿吧', 'validation');
      payload.free_text = text.slice(0, 80);
    }
    let { data, error } = await this.client.from('wishes').insert(payload).select('*, dishes(name)').single();
    // 兼容还没执行 002_wish_nickname.sql 的旧库：缺 nickname 列时退回不带昵称写入
    if (error && (error as { code?: string }).code === '42703' && payload.nickname) {
      delete payload.nickname;
      ({ data, error } = await this.client.from('wishes').insert(payload).select('*, dishes(name)').single());
    }
    if (error) fail(error);
    return toWish(data as Row);
  }

  async setWishStatus(id: ID, status: WishStatus): Promise<void> {
    const { error } = await this.client.from('wishes').update({ status }).eq('id', id);
    if (error) fail(error);
  }

  async deleteWish(id: ID): Promise<void> {
    const { error } = await this.client.from('wishes').delete().eq('id', id);
    if (error) fail(error);
  }

  // ---------- 评论 ----------

  async listComments(dishId: ID): Promise<Comment[]> {
    const { data, error } = await this.client
      .from('dish_comments')
      .select('*')
      .eq('dish_id', dishId)
      .order('created_at', { ascending: false });
    if (error) fail(error);
    return ((data ?? []) as Row[]).map((row) => ({
      id: String(row.id),
      dishId: String(row.dish_id),
      userId: String(row.user_id),
      nickname: String(row.nickname ?? '家里人'),
      body: String(row.body),
      createdAt: String(row.created_at),
    }));
  }

  async addComment(dishId: ID, body: string): Promise<Comment> {
    const session = await this.sessionOf();
    if (!session) throw new BackendError('请先登录', 'auth');
    const text = clean(body);
    if (!text) throw new BackendError('写点什么再发布吧', 'validation');
    if (text.length > COMMENT_MAX_LENGTH) throw new BackendError(`一条最多 ${COMMENT_MAX_LENGTH} 个字`, 'validation');
    const { data, error } = await this.client
      .from('dish_comments')
      .insert({ dish_id: dishId, user_id: session.userId, nickname: session.nickname, body: text })
      .select('*')
      .single();
    if (error) fail(error);
    return {
      id: String(data.id),
      dishId: String(data.dish_id),
      userId: String(data.user_id),
      nickname: String(data.nickname ?? session.nickname),
      body: String(data.body),
      createdAt: String(data.created_at),
    };
  }

  async deleteComment(id: ID): Promise<void> {
    const { error } = await this.client.from('dish_comments').delete().eq('id', id);
    if (error) fail(error);
  }

  // ---------- 菜谱 ----------

  async listRecipes(query: RecipeQuery = {}): Promise<Recipe[]> {
    let builder = this.client.from('recipes').select('*').order('updated_at', { ascending: false });
    if (query.categoryId) builder = builder.eq('category_id', query.categoryId);
    const q = clean(query.search);
    if (q) builder = builder.or(`title.ilike.%${q}%,description.ilike.%${q}%,notes.ilike.%${q}%`);
    const { data, error } = await builder;
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(toRecipe);
  }

  async getRecipe(id: ID): Promise<Recipe | null> {
    const { data, error } = await this.client.from('recipes').select('*').eq('id', id).maybeSingle();
    if (error) {
      if (/0 rows|multiple/i.test(error.message)) return null;
      fail(error);
    }
    return data ? toRecipe(data as Row) : null;
  }

  async saveRecipe(input: RecipeInput & { id?: ID }): Promise<Recipe> {
    const title = clean(input.title);
    if (!title) throw new BackendError('菜名不能为空', 'validation');
    if (input.steps.length === 0) throw new BackendError('至少写一步做法', 'validation');
    const payload = {
      title,
      category_id: input.categoryId,
      description: clean(input.description),
      notes: clean(input.notes),
      dish_id: input.dishId,
      ingredients: input.ingredients.map((item) => ({ name: clean(item.name), amount: clean(item.amount) })),
      steps: input.steps.map((step) => step.trim()).filter(Boolean),
    };
    if (input.id) {
      const { data, error } = await this.client.from('recipes').update(payload).eq('id', input.id).select('*').single();
      if (error) fail(error);
      return toRecipe(data as Row);
    }
    const { data, error } = await this.client.from('recipes').insert(payload).select('*').single();
    if (error) fail(error);
    return toRecipe(data as Row);
  }

  async deleteRecipe(id: ID): Promise<void> {
    const { error } = await this.client.from('recipes').delete().eq('id', id);
    if (error) fail(error);
  }

  // ---------- 支持设置 ----------

  async getSupportSettings(): Promise<SupportSettings> {
    const { data, error } = await this.client.from('support_settings').select('*').limit(1).maybeSingle();
    if (error) fail(error);
    return {
      wechatQrUrl: (data?.wechat_qr as string | null) ?? undefined,
      alipayQrUrl: (data?.alipay_qr as string | null) ?? undefined,
      note: (data?.note as string | null) ?? undefined,
    };
  }

  async saveSupportSettings(input: SupportSettings): Promise<SupportSettings> {
    const payload = {
      id: true,
      wechat_qr: clean(input.wechatQrUrl) || null,
      alipay_qr: clean(input.alipayQrUrl) || null,
      note: clean(input.note).slice(0, 40) || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await this.client.from('support_settings').upsert(payload, { onConflict: 'id' });
    if (error) fail(error);
    return {
      wechatQrUrl: payload.wechat_qr ?? undefined,
      alipayQrUrl: payload.alipay_qr ?? undefined,
      note: payload.note ?? undefined,
    };
  }

  // ---------- 采购清单 ----------

  async listShopping(): Promise<ShoppingItem[]> {
    const { data, error } = await this.client.from('shopping_items').select('*');
    if (error) fail(error);
    const items = ((data ?? []) as Row[]).map((row) => ({
      id: String(row.id),
      text: String(row.text),
      done: Boolean(row.done),
      sort: Number(row.sort ?? 0),
      createdAt: String(row.created_at),
      doneAt: (row.done_at as string | null) ?? undefined,
    }));
    return items.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (a.done) return String(b.doneAt ?? '').localeCompare(String(a.doneAt ?? ''));
      return a.sort - b.sort;
    });
  }

  async addShopping(text: string): Promise<ShoppingItem> {
    const value = clean(text).slice(0, SHOPPING_TEXT_MAX);
    if (!value) throw new BackendError('写点什么再添加吧', 'validation');
    const { data: last } = await this.client
      .from('shopping_items')
      .select('sort')
      .order('sort', { ascending: false })
      .limit(1)
      .maybeSingle();
    const sort = Number(last?.sort ?? 0) + 10;
    const { data, error } = await this.client.from('shopping_items').insert({ text: value, sort }).select('*').single();
    if (error) fail(error);
    return {
      id: String(data.id),
      text: String(data.text),
      done: Boolean(data.done),
      sort: Number(data.sort),
      createdAt: String(data.created_at),
      doneAt: (data.done_at as string | null) ?? undefined,
    };
  }

  async updateShopping(id: ID, patch: ShoppingPatch): Promise<ShoppingItem> {
    const payload: Row = {};
    if (patch.text !== undefined) {
      const value = clean(patch.text).slice(0, SHOPPING_TEXT_MAX);
      if (!value) throw new BackendError('名字不能为空', 'validation');
      payload.text = value;
    }
    if (patch.done !== undefined) {
      payload.done = patch.done;
      payload.done_at = patch.done ? new Date().toISOString() : null;
    }
    const { data, error } = await this.client.from('shopping_items').update(payload).eq('id', id).select('*').single();
    if (error) fail(error);
    return {
      id: String(data.id),
      text: String(data.text),
      done: Boolean(data.done),
      sort: Number(data.sort),
      createdAt: String(data.created_at),
      doneAt: (data.done_at as string | null) ?? undefined,
    };
  }

  async deleteShopping(id: ID): Promise<void> {
    const { error } = await this.client.from('shopping_items').delete().eq('id', id);
    if (error) fail(error);
  }

  // ---------- 图片 ----------

  async uploadAvatar(file: Blob): Promise<string> {
    const session = await this.sessionOf();
    if (!session) throw new BackendError('请先登录', 'auth');
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${session.userId}/${Date.now()}.${ext}`;
    const { error } = await this.client.storage
      .from('avatars')
      .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: true });
    if (error) {
      if (/bucket not found/i.test(error.message)) {
        throw new BackendError('头像存储桶还没建好，请先在 Supabase 执行 003_avatars_bucket.sql', 'forbidden');
      }
      fail(error);
    }
    const { data } = this.client.storage.from('avatars').getPublicUrl(path);
    return data.publicUrl;
  }

  async uploadImage(file: Blob): Promise<string> {
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await this.client.storage
      .from(IMAGE_BUCKET)
      .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
    if (error) fail(error);
    const { data } = this.client.storage.from(IMAGE_BUCKET).getPublicUrl(path);
    return data.publicUrl;
  }
}

export { PAGE_SIZE };
