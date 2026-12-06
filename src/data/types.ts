export type ID = string;

export type Role = 'admin' | 'guest';

export interface Session {
  userId: ID;
  nickname: string;
  role: Role;
  anonymous: boolean;
  avatarUrl?: string;
}

export interface ShoppingItem {
  id: ID;
  text: string;
  done: boolean;
  sort: number;
  createdAt: string;
  doneAt?: string;
}

export const SHOPPING_TEXT_MAX = 60;

export interface ShoppingPatch {
  text?: string;
  done?: boolean;
}

export interface SupportSettings {
  wechatQrUrl?: string;
  alipayQrUrl?: string;
  note?: string;
}

export interface ProfileInput {
  nickname?: string;
  avatarUrl?: string;
}

export interface Category {
  id: ID;
  name: string;
  sort: number;
  hidden: boolean;
}

export interface Dish {
  id: ID;
  name: string;
  categoryId: ID;
  description: string;
  imageUrl?: string;
  pinned: boolean;
  sort: number;
  createdAt: string;
  updatedAt: string;
}

export interface DishView extends Dish {
  categoryName: string;
  avgScore: number | null;
  ratingCount: number;
  favorite: boolean;
  myScore: number | null;
  wishCount: number;
  lastWishedAt: string | null;
}

export interface Ingredient {
  name: string;
  amount: string;
}

export interface Recipe {
  id: ID;
  title: string;
  categoryId: ID | null;
  description: string;
  notes: string;
  dishId: ID | null;
  ingredients: Ingredient[];
  steps: string[];
  createdAt: string;
  updatedAt: string;
}

export type WishStatus = 'open' | 'done';

export interface Wish {
  id: ID;
  userId: ID;
  nickname: string;
  dishId: ID | null;
  dishName: string | null;
  freeText: string | null;
  wishDate: string;
  status: WishStatus;
  createdAt: string;
}

/** 单条评论的字数上限；前后端共用。 */
export const COMMENT_MAX_LENGTH = 120;

export interface Comment {
  id: ID;
  dishId: ID;
  userId: ID;
  nickname: string;
  body: string;
  createdAt: string;
}

export type DishInput = {
  name: string;
  categoryId: ID;
  description: string;
  imageUrl?: string;
  pinned: boolean;
  sort: number;
};

export type RecipeInput = {
  title: string;
  categoryId: ID | null;
  description: string;
  notes: string;
  dishId: ID | null;
  ingredients: Ingredient[];
  steps: string[];
};

export type WishInput = { dishId?: ID; freeText?: string };

export interface DishPage {
  items: DishView[];
  next: string | null;
}

export interface DishQuery {
  categoryId?: ID;
  search?: string;
  cursor?: string | null;
  limit?: number;
}

export const PAGE_SIZE = 24;
