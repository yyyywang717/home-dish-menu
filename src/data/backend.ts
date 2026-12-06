import type {
  Comment,
  Category,
  Dish,
  DishInput,
  DishPage,
  DishQuery,
  DishView,
  ID,
  Recipe,
  ProfileInput,
  RecipeInput,
  Session,
  ShoppingItem,
  ShoppingPatch,
  SupportSettings,
  Wish,
  WishInput,
  WishStatus,
} from './types.ts';

export type BackendErrorCode =
  | 'duplicate-wish'
  | 'validation'
  | 'auth'
  | 'forbidden'
  | 'not-found'
  | 'readonly';

export class BackendError extends Error {
  readonly code: BackendErrorCode;

  constructor(message: string, code: BackendErrorCode = 'validation') {
    super(message);
    this.name = 'BackendError';
    this.code = code;
  }
}

export interface CategoryInput {
  id?: ID;
  name: string;
  sort: number;
  hidden: boolean;
}

export interface RecipeQuery {
  search?: string;
  categoryId?: ID | null;
}

export interface MenuBackend {
  readonly mode: 'local' | 'supabase';

  session(): Promise<Session | null>;
  updateProfile(input: ProfileInput): Promise<Session>;
  listShopping(): Promise<ShoppingItem[]>;
  addShopping(text: string): Promise<ShoppingItem>;
  updateShopping(id: ID, patch: ShoppingPatch): Promise<ShoppingItem>;
  deleteShopping(id: ID): Promise<void>;
  getSupportSettings(): Promise<SupportSettings>;
  saveSupportSettings(input: SupportSettings): Promise<SupportSettings>;
  signInAnonymous(): Promise<Session>;
  signInAdmin(email: string, password: string): Promise<Session>;
  signOut(): Promise<void>;

  listCategories(includeHidden?: boolean): Promise<Category[]>;
  saveCategory(input: CategoryInput): Promise<Category>;

  listDishes(query: DishQuery): Promise<DishPage>;
  getDish(id: ID): Promise<DishView | null>;
  saveDish(input: DishInput & { id?: ID }): Promise<Dish>;
  deleteDish(id: ID): Promise<void>;

  toggleFavorite(dishId: ID): Promise<boolean>;
  listFavorites(): Promise<DishView[]>;
  rateDish(dishId: ID, score: number): Promise<void>;

  listWishes(status: WishStatus | 'all'): Promise<Wish[]>;
  createWish(input: WishInput): Promise<Wish>;

  /** 评论：所有人可读，任何人（含匿名访客）可写，只能删自己的（管理员可删任意）。 */
  listComments(dishId: ID): Promise<Comment[]>;
  addComment(dishId: ID, body: string): Promise<Comment>;
  deleteComment(id: ID): Promise<void>;
  setWishStatus(id: ID, status: WishStatus): Promise<void>;
  deleteWish(id: ID): Promise<void>;

  listRecipes(query?: RecipeQuery): Promise<Recipe[]>;
  getRecipe(id: ID): Promise<Recipe | null>;
  saveRecipe(input: RecipeInput & { id?: ID }): Promise<Recipe>;
  deleteRecipe(id: ID): Promise<void>;

  uploadImage(file: Blob): Promise<string>;
  /** 头像走独立桶：每个登录用户可以写自己目录下的文件。 */
  uploadAvatar(file: Blob): Promise<string>;
}
