import {
  BackendError,
  type CategoryInput,
  type MenuBackend,
  type RecipeQuery,
} from './backend.ts';
import { localDateISO } from './date.ts';
import { createSeed, type Seed } from './seed.ts';
import { paginate, sortDishes } from './sort.ts';
import { averageScore } from './stats.ts';
import { PAGE_SIZE } from './types.ts';
import { COMMENT_MAX_LENGTH, SHOPPING_TEXT_MAX } from './types.ts';
import type {
  Comment,
  Category,
  Dish,
  DishInput,
  DishPage,
  DishQuery,
  DishView,
  ID,
  ProfileInput,
  Recipe,
  RecipeInput,
  Session,
  ShoppingItem,
  ShoppingPatch,
  SupportSettings,
  Wish,
  WishInput,
  WishStatus,
} from './types.ts';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStore implements KeyValueStore {
  private readonly map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const STORAGE_KEY = 'dish-menu:v1';
const ADMIN_EMAIL = 'admin@home.local';
const ADMIN_PASSWORD = 'home123';

interface Data {
  categories: Category[];
  dishes: Dish[];
  recipes: Recipe[];
  wishes: Wish[];
  comments: Comment[];
  ratings: Record<string, number>;
  favorites: string[];
  users: Record<string, string>;
  session: Session | null;
  settings: SupportSettings;
  shopping: ShoppingItem[];
}

const pair = (userId: ID, dishId: ID) => `${userId}:${dishId}`;
const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
const clean = (value: string) => value.trim();

function defaultStore(): KeyValueStore {
  if (typeof localStorage !== 'undefined') return localStorage;
  return new MemoryStore();
}

export class LocalBackend implements MenuBackend {
  readonly mode = 'local' as const;

  private data: Data;
  private readonly store: KeyValueStore;
  private readonly now: () => Date;

  constructor(options: { store?: KeyValueStore; now?: () => Date; seed?: Seed } = {}) {
    this.store = options.store ?? defaultStore();
    this.now = options.now ?? (() => new Date());
    this.data = this.restore(options.seed ?? createSeed());
  }

  private restore(seed: Seed): Data {
    const raw = this.store.getItem(STORAGE_KEY);
    const empty: Data = {
      categories: seed.categories,
      dishes: seed.dishes,
      recipes: seed.recipes,
      wishes: [],
      comments: seed.comments,
      ratings: {},
      favorites: [],
      users: {},
      session: null,
      settings: seed.settings,
      shopping: [],
    };
    if (!raw) return empty;
    try {
      const parsed = JSON.parse(raw) as Partial<Data>;
      if (!parsed || !Array.isArray(parsed.dishes)) return empty;
      return {
        categories: parsed.categories ?? seed.categories,
        dishes: parsed.dishes,
        recipes: parsed.recipes ?? seed.recipes,
        wishes: parsed.wishes ?? [],
        comments: parsed.comments ?? seed.comments,
        ratings: parsed.ratings ?? {},
        favorites: parsed.favorites ?? [],
        users: parsed.users ?? {},
        session: parsed.session ?? null,
        settings: parsed.settings ?? seed.settings,
        shopping: parsed.shopping ?? [],
      };
    } catch {
      // 本地数据损坏时回到种子数据，不让应用卡在白屏
      return empty;
    }
  }

  private persist(): void {
    try {
      this.store.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // 配额写满时静默降级，界面继续可用
    }
  }

  private stamp(): string {
    return this.now().toISOString();
  }

  private requireSession(): Session {
    if (!this.data.session) throw new BackendError('还没有建立会话，请刷新页面重试', 'auth');
    return this.data.session;
  }

  private requireAdmin(): Session {
    const session = this.requireSession();
    if (session.role !== 'admin') throw new BackendError('只有管理员能操作这里', 'forbidden');
    return session;
  }

  private categoryName(id: ID): string {
    return this.data.categories.find((c) => c.id === id)?.name ?? '未分类';
  }

  private viewOf(dish: Dish, session: Session | null): DishView {
    const scores = Object.entries(this.data.ratings)
      .filter(([key]) => key.split(':')[1] === dish.id)
      .map(([, score]) => score);
    const wishes = this.data.wishes.filter((w) => w.dishId === dish.id);
    const mine = session ? this.data.ratings[pair(session.userId, dish.id)] : undefined;
    return {
      ...dish,
      categoryName: this.categoryName(dish.categoryId),
      avgScore: averageScore(scores),
      ratingCount: scores.length,
      favorite: session ? this.data.favorites.includes(pair(session.userId, dish.id)) : false,
      myScore: mine ?? null,
      wishCount: wishes.length,
      lastWishedAt:
        wishes.length === 0
          ? null
          : wishes
              .map((w) => w.createdAt)
              .sort()
              .at(-1) ?? null,
    };
  }

  async session(): Promise<Session | null> {
    return this.data.session ? { ...this.data.session } : null;
  }

  async signInAnonymous(): Promise<Session> {
    if (this.data.session) return { ...this.data.session };
    const id = uid('guest');
    const nickname = `家人${String(1000 + Math.floor(Math.random() * 9000))}`;
    this.data.users[id] = nickname;
    this.data.session = { userId: id, nickname, role: 'guest', anonymous: true };
    this.persist();
    return { ...this.data.session };
  }

  async signInAdmin(email: string, password: string): Promise<Session> {
    if (clean(email).toLowerCase() !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
      throw new BackendError('邮箱或密码不对', 'auth');
    }
    this.data.session = { userId: 'admin', nickname: '主理人', role: 'admin', anonymous: false };
    this.persist();
    return { ...this.data.session };
  }

  async listShopping(): Promise<ShoppingItem[]> {
    this.requireAdmin();
    return this.sortedShopping().map((item) => ({ ...item }));
  }

  async addShopping(text: string): Promise<ShoppingItem> {
    this.requireAdmin();
    const value = clean(text).slice(0, SHOPPING_TEXT_MAX);
    if (!value) throw new BackendError('写点什么再添加吧', 'validation');
    const last = this.data.shopping.reduce((max, item) => Math.max(max, item.sort), 0);
    const item: ShoppingItem = {
      id: uid('shop'),
      text: value,
      done: false,
      sort: last + 10,
      createdAt: this.now().toISOString(),
    };
    this.data.shopping.push(item);
    this.persist();
    return { ...item };
  }

  async updateShopping(id: ID, patch: ShoppingPatch): Promise<ShoppingItem> {
    this.requireAdmin();
    const target = this.data.shopping.find((item) => item.id === id);
    if (!target) throw new BackendError('这一条已经不在了', 'not-found');
    if (patch.text !== undefined) {
      const value = clean(patch.text).slice(0, SHOPPING_TEXT_MAX);
      if (!value) throw new BackendError('内容不能为空', 'validation');
      target.text = value;
    }
    if (patch.done !== undefined) {
      target.done = patch.done;
      target.doneAt = patch.done ? this.now().toISOString() : undefined;
      if (patch.done) {
        const doneMax = this.data.shopping.reduce(
          (max, item) => (item.done && item.id !== id ? Math.max(max, item.sort) : max),
          0,
        );
        target.sort = doneMax + 10;
      }
    }
    this.persist();
    return { ...target };
  }

  async deleteShopping(id: ID): Promise<void> {
    this.requireAdmin();
    this.data.shopping = this.data.shopping.filter((item) => item.id !== id);
    this.persist();
  }

  private sortedShopping(): ShoppingItem[] {
    const undone = this.data.shopping
      .filter((item) => !item.done)
      .sort((a, b) => a.sort - b.sort || a.createdAt.localeCompare(b.createdAt));
    const done = this.data.shopping
      .filter((item) => item.done)
      .sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '') || b.sort - a.sort);
    return [...undone, ...done];
  }

  async getSupportSettings(): Promise<SupportSettings> {
    return { ...this.data.settings };
  }

  async saveSupportSettings(input: SupportSettings): Promise<SupportSettings> {
    this.requireAdmin();
    const next: SupportSettings = {
      wechatQrUrl: input.wechatQrUrl?.trim() || undefined,
      alipayQrUrl: input.alipayQrUrl?.trim() || undefined,
      note: input.note?.trim().slice(0, 40) || undefined,
    };
    this.data.settings = next;
    this.persist();
    return { ...next };
  }

  async updateProfile(input: ProfileInput): Promise<Session> {
    const session = this.requireSession();
    const nickname = input.nickname === undefined ? session.nickname : clean(input.nickname);
    if (!nickname) throw new BackendError('名字不能为空', 'validation');
    if (nickname.length > 16) throw new BackendError('名字最多 16 个字', 'validation');
    const avatarUrl =
      input.avatarUrl === undefined ? session.avatarUrl : clean(input.avatarUrl) || undefined;
    this.data.session = { ...session, nickname, avatarUrl };
    if (session.role !== 'admin') this.data.users[session.userId] = nickname;
    this.persist();
    return { ...this.data.session };
  }

  async signOut(): Promise<void> {
    this.data.session = null;
    this.persist();
  }

  async listCategories(includeHidden = false): Promise<Category[]> {
    return [...this.data.categories]
      .filter((category) => includeHidden || !category.hidden)
      .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  }

  async saveCategory(input: CategoryInput): Promise<Category> {
    this.requireAdmin();
    const name = clean(input.name);
    if (!name) throw new BackendError('分类名不能为空');
    if (input.id) {
      const target = this.data.categories.find((c) => c.id === input.id);
      if (!target) throw new BackendError('分类不存在', 'not-found');
      target.name = name;
      target.sort = input.sort;
      target.hidden = input.hidden;
      this.persist();
      return { ...target };
    }
    const category: Category = {
      id: uid('cat'),
      name,
      sort: input.sort,
      hidden: input.hidden,
    };
    this.data.categories.push(category);
    this.persist();
    return { ...category };
  }

  async listDishes(query: DishQuery): Promise<DishPage> {
    const session = this.data.session;
    const q = clean(query.search ?? '').toLowerCase();
    const filtered = this.data.dishes.filter((dish) => {
      if (query.categoryId && dish.categoryId !== query.categoryId) return false;
      if (!q) return true;
      const haystack = `${dish.name} ${dish.description} ${this.categoryName(dish.categoryId)}`.toLowerCase();
      return haystack.includes(q);
    });
    const sorted = sortDishes(filtered);
    const page = paginate(sorted, query.limit ?? PAGE_SIZE, query.cursor);
    return { items: page.items.map((d) => this.viewOf(d, session)), next: page.next };
  }

  async getDish(id: ID): Promise<DishView | null> {
    const dish = this.data.dishes.find((d) => d.id === id);
    return dish ? this.viewOf(dish, this.data.session) : null;
  }

  async saveDish(input: DishInput & { id?: ID }): Promise<Dish> {
    this.requireAdmin();
    const name = clean(input.name);
    if (!name) throw new BackendError('菜名不能为空');
    if (!this.data.categories.some((c) => c.id === input.categoryId)) {
      throw new BackendError('请选择分类');
    }
    const stamp = this.stamp();
    if (input.id) {
      const target = this.data.dishes.find((d) => d.id === input.id);
      if (!target) throw new BackendError('菜品不存在', 'not-found');
      Object.assign(target, {
        name,
        categoryId: input.categoryId,
        description: clean(input.description),
        imageUrl: input.imageUrl,
        pinned: input.pinned,
        sort: input.sort,
        updatedAt: stamp,
      });
      this.persist();
      return { ...target };
    }
    const maxSort = this.data.dishes.reduce((max, d) => Math.max(max, d.sort), 0);
    const dish: Dish = {
      id: uid('dish'),
      name,
      categoryId: input.categoryId,
      description: clean(input.description),
      imageUrl: input.imageUrl,
      pinned: input.pinned,
      sort: input.sort || maxSort + 1,
      createdAt: stamp,
      updatedAt: stamp,
    };
    this.data.dishes.push(dish);
    this.persist();
    return { ...dish };
  }

  async deleteDish(id: ID): Promise<void> {
    this.requireAdmin();
    this.data.dishes = this.data.dishes.filter((d) => d.id !== id);
    this.data.wishes = this.data.wishes.filter((w) => w.dishId !== id);
    for (const key of Object.keys(this.data.ratings)) {
      if (key.split(':')[1] === id) delete this.data.ratings[key];
    }
    this.data.favorites = this.data.favorites.filter((key) => key.split(':')[1] !== id);
    this.persist();
  }

  async toggleFavorite(dishId: ID): Promise<boolean> {
    const session = this.requireSession();
    const key = pair(session.userId, dishId);
    const index = this.data.favorites.indexOf(key);
    if (index >= 0) this.data.favorites.splice(index, 1);
    else this.data.favorites.unshift(key);
    this.persist();
    return index < 0;
  }

  async listFavorites(): Promise<DishView[]> {
    const session = this.requireSession();
    return this.data.favorites
      .filter((key) => key.startsWith(`${session.userId}:`))
      .map((key) => this.data.dishes.find((d) => d.id === key.split(':')[1]))
      .filter((d): d is Dish => Boolean(d))
      .map((d) => this.viewOf(d, session));
  }

  async rateDish(dishId: ID, score: number): Promise<void> {
    const session = this.requireSession();
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      throw new BackendError('评分只能是 1 到 5 星');
    }
    this.data.ratings[pair(session.userId, dishId)] = score;
    this.persist();
  }

  async listWishes(status: WishStatus | 'all'): Promise<Wish[]> {
    const session = this.data.session;
    const isAdmin = session?.role === 'admin';
    return this.data.wishes
      .filter((w) => (isAdmin || w.userId === session?.userId) && (status === 'all' || w.status === status))
      .slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  async createWish(input: WishInput): Promise<Wish> {
    const session = this.requireSession();
    const today = localDateISO(this.now());
    const stamp = this.stamp();
    if (input.dishId) {
      const dish = this.data.dishes.find((d) => d.id === input.dishId);
      if (!dish) throw new BackendError('这道菜已经不在菜单里了', 'not-found');
      const exists = this.data.wishes.some(
        (w) => w.userId === session.userId && w.dishId === dish.id && w.wishDate === today,
      );
      if (exists) throw new BackendError('今天已经点过这道菜了', 'duplicate-wish');
      const wish: Wish = {
        id: uid('wish'),
        userId: session.userId,
        nickname: session.nickname,
        dishId: dish.id,
        dishName: dish.name,
        freeText: null,
        wishDate: today,
        status: 'open',
        createdAt: stamp,
      };
      this.data.wishes.push(wish);
      this.persist();
      return { ...wish };
    }
    const text = clean(input.freeText ?? '');
    if (!text) throw new BackendError('想吃的菜写一句吧');
    const wish: Wish = {
      id: uid('wish'),
      userId: session.userId,
      nickname: session.nickname,
      dishId: null,
      dishName: null,
      freeText: text,
      wishDate: today,
      status: 'open',
      createdAt: stamp,
    };
    this.data.wishes.push(wish);
    this.persist();
    return { ...wish };
  }

  async setWishStatus(id: ID, status: WishStatus): Promise<void> {
    this.requireAdmin();
    const wish = this.data.wishes.find((w) => w.id === id);
    if (!wish) throw new BackendError('愿望不存在', 'not-found');
    wish.status = status;
    this.persist();
  }

  async deleteWish(id: ID): Promise<void> {
    this.requireAdmin();
    this.data.wishes = this.data.wishes.filter((w) => w.id !== id);
    this.persist();
  }

  async listRecipes(query: RecipeQuery = {}): Promise<Recipe[]> {
    this.requireAdmin();
    const q = clean(query.search ?? '').toLowerCase();
    return this.data.recipes
      .filter((recipe) => {
        if (query.categoryId && recipe.categoryId !== query.categoryId) return false;
        if (!q) return true;
        const haystack = [
          recipe.title,
          recipe.description,
          ...recipe.ingredients.map((i) => i.name),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .slice()
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }

  async getRecipe(id: ID): Promise<Recipe | null> {
    this.requireAdmin();
    const recipe = this.data.recipes.find((r) => r.id === id);
    return recipe ? { ...recipe } : null;
  }

  async saveRecipe(input: RecipeInput & { id?: ID }): Promise<Recipe> {
    this.requireAdmin();
    const title = clean(input.title);
    if (!title) throw new BackendError('菜谱名不能为空');
    const ingredients = input.ingredients
      .map((i) => ({ name: clean(i.name), amount: clean(i.amount) }))
      .filter((i) => i.name.length > 0);
    const steps = input.steps.map(clean).filter((s) => s.length > 0);
    if (steps.length === 0) throw new BackendError('至少需要一步做法');
    const stamp = this.stamp();
    if (input.id) {
      const target = this.data.recipes.find((r) => r.id === input.id);
      if (!target) throw new BackendError('菜谱不存在', 'not-found');
      Object.assign(target, {
        title,
        categoryId: input.categoryId,
        description: clean(input.description),
        notes: clean(input.notes),
        dishId: input.dishId,
        ingredients,
        steps,
        updatedAt: stamp,
      });
      this.persist();
      return { ...target };
    }
    const recipe: Recipe = {
      id: uid('recipe'),
      title,
      categoryId: input.categoryId,
      description: clean(input.description),
      notes: clean(input.notes),
      dishId: input.dishId,
      ingredients,
      steps,
      createdAt: stamp,
      updatedAt: stamp,
    };
    this.data.recipes.push(recipe);
    this.persist();
    return { ...recipe };
  }

  async deleteRecipe(id: ID): Promise<void> {
    this.requireAdmin();
    this.data.recipes = this.data.recipes.filter((r) => r.id !== id);
    this.persist();
  }

  /** 评论：所有登录身份都能读；写入不限次数，单条 1–120 字；只能删自己的，管理员可删任意。 */
  async listComments(dishId: ID): Promise<Comment[]> {
    return this.data.comments
      .filter((c) => c.dishId === dishId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((c) => ({ ...c }));
  }

  async addComment(dishId: ID, body: string): Promise<Comment> {
    const session = this.requireSession();
    const dish = this.data.dishes.find((d) => d.id === dishId);
    if (!dish) throw new BackendError('这道菜已经不在菜单里了', 'not-found');
    const text = body.trim();
    if (!text) throw new BackendError('写点什么再发布吧', 'validation');
    if (text.length > COMMENT_MAX_LENGTH) {
      throw new BackendError(`一条最多 ${COMMENT_MAX_LENGTH} 个字`, 'validation');
    }
    const comment: Comment = {
      id: uid('comment'),
      dishId,
      userId: session.userId,
      nickname: session.nickname,
      body: text,
      createdAt: this.stamp(),
    };
    this.data.comments.push(comment);
    this.persist();
    return { ...comment };
  }

  async deleteComment(id: ID): Promise<void> {
    const session = this.requireSession();
    const comment = this.data.comments.find((c) => c.id === id);
    if (!comment) throw new BackendError('这条评论已经不在了', 'not-found');
    if (comment.userId !== session.userId && session.role !== 'admin') {
      throw new BackendError('只能删自己的评论', 'forbidden');
    }
    this.data.comments = this.data.comments.filter((c) => c.id !== id);
    this.persist();
  }

  async uploadImage(file: Blob): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      if (typeof FileReader === 'undefined') {
        reject(new BackendError('当前环境不支持读取图片', 'readonly'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new BackendError('图片读取失败'));
      reader.readAsDataURL(file);
    });
  }

  /** 测试与调试用：跳过管理员校验直接写入，仅供单测造数。 */
  async __unsafeSeedReset(seed: Seed): Promise<void> {
    this.data = {
      categories: seed.categories,
      dishes: seed.dishes,
      recipes: seed.recipes,
      wishes: [],
      comments: seed.comments,
      ratings: {},
      favorites: [],
      users: {},
      session: null,
      settings: seed.settings,
      shopping: [],
    };
    this.persist();
  }
}
