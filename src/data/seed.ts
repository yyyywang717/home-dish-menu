import type { Category, Comment, Dish, Recipe, SupportSettings } from './types.ts';

export interface Seed {
  categories: Category[];
  dishes: Dish[];
  recipes: Recipe[];
  comments: Comment[];
  settings: SupportSettings;
}

const t = (day: string) => `${day}T10:00:00.000Z`;

const categories: Category[] = [
  { id: 'cat-meat', name: '肉类', sort: 10, hidden: false },
  { id: 'cat-veg', name: '蔬菜', sort: 20, hidden: false },
  { id: 'cat-sea', name: '海鲜', sort: 30, hidden: false },
  { id: 'cat-staple', name: '主食', sort: 40, hidden: false },
  { id: 'cat-jp', name: '日料', sort: 50, hidden: false },
  { id: 'cat-fr', name: '法餐', sort: 60, hidden: false },
];

interface Row {
  name: string;
  categoryId: string;
  description: string;
  imageUrl: string;
  pinned?: boolean;
  sort?: number;
  day: string;
}

const rows: Row[] = [
  { name: '红烧肉', categoryId: 'cat-meat', description: '冰糖炒色，小火慢炖四十分钟，肥而不腻。', imageUrl: './food/meat.svg', pinned: true, sort: 1, day: '2026-11-02' },
  { name: '黑椒牛排', categoryId: 'cat-meat', description: '厚切西冷，海盐黑椒，五分熟最香。', imageUrl: './food/meat.svg', sort: 2, day: '2026-11-05' },
  { name: '可乐鸡翅', categoryId: 'cat-meat', description: '不用一滴水，收汁到发亮。', imageUrl: './food/meat.svg', sort: 3, day: '2026-11-08' },
  { name: '清炒时蔬', categoryId: 'cat-veg', description: '当天买的菜心，蒜片爆香，三十秒出锅。', imageUrl: './food/veg.svg', sort: 4, day: '2026-11-09' },
  { name: '蒜蓉西兰花', categoryId: 'cat-veg', description: '焯水一分钟，蒜末热油一泼。', imageUrl: './food/veg.svg', sort: 5, day: '2026-11-11' },
  { name: '地三鲜', categoryId: 'cat-veg', description: '土豆茄子青椒，先炸后炒，下饭。', imageUrl: './food/veg.svg', sort: 6, day: '2026-11-12' },
  { name: '清蒸鲈鱼', categoryId: 'cat-sea', description: '水开上锅八分钟，淋一勺热油。', imageUrl: './food/sea.svg', pinned: true, sort: 7, day: '2026-11-14' },
  { name: '香煎三文鱼', categoryId: 'cat-sea', description: '皮朝下煎脆，挤半个柠檬。', imageUrl: './food/sea.svg', sort: 8, day: '2026-11-16' },
  { name: '白灼虾', categoryId: 'cat-sea', description: '滚水三十秒，蘸姜丝醋。', imageUrl: './food/sea.svg', sort: 9, day: '2026-11-18' },
  { name: '葱油拌面', categoryId: 'cat-staple', description: '小葱熬到焦香，拌上细面。', imageUrl: './food/staple.svg', sort: 10, day: '2026-11-19' },
  { name: '蛋炒饭', categoryId: 'cat-staple', description: '隔夜饭，大火快炒，粒粒分明。', imageUrl: './food/staple.svg', sort: 11, day: '2026-11-21' },
  { name: '牛肉丸汤', categoryId: 'cat-staple', description: '手打丸子，清汤撒芹菜末。', imageUrl: './food/staple.svg', sort: 12, day: '2026-11-22' },
  { name: '寿喜锅', categoryId: 'cat-jp', description: '酱油味淋清酒一比一比一，涮牛肉。', imageUrl: './food/jp.svg', sort: 13, day: '2026-11-24' },
  { name: '三文鱼刺身', categoryId: 'cat-jp', description: '厚切，配山葵与酱油。', imageUrl: './food/jp.svg', sort: 14, day: '2026-11-25' },
  { name: '亲子丼', categoryId: 'cat-jp', description: '鸡腿肉滑蛋盖饭，半熟最好。', imageUrl: './food/jp.svg', sort: 15, day: '2026-11-26' },
  { name: '红酒炖牛肉', categoryId: 'cat-fr', description: '红酒、胡萝卜、百里香，炖两小时。', imageUrl: './food/fr.svg', sort: 16, day: '2026-11-27' },
  { name: '法式洋葱汤', categoryId: 'cat-fr', description: '洋葱炒到焦糖色，盖一片芝士面包。', imageUrl: './food/fr.svg', sort: 17, day: '2026-11-28' },
  { name: '香煎鸭胸', categoryId: 'cat-fr', description: '皮面划十字，煎出油再进烤箱。', imageUrl: './food/fr.svg', sort: 18, day: '2026-11-29' },
];

const dishes: Dish[] = rows.map((row, index) => ({
  id: `dish-${String(index + 1).padStart(2, '0')}`,
  name: row.name,
  categoryId: row.categoryId,
  description: row.description,
  imageUrl: row.imageUrl,
  pinned: row.pinned ?? false,
  sort: row.sort ?? index + 1,
  createdAt: t(row.day),
  updatedAt: t(row.day),
}));

const recipes: Recipe[] = [
  {
    id: 'recipe-01',
    title: '清蒸鲈鱼',
    categoryId: 'cat-sea',
    description: '家里最稳的一道菜，八分钟一条鱼。',
    notes: '鱼一定要新鲜，眼睛清亮的才买。',
    dishId: 'dish-07',
    ingredients: [
      { name: '鲈鱼', amount: '1 条（约 500g）' },
      { name: '姜', amount: '5 片' },
      { name: '小葱', amount: '3 根' },
      { name: '蒸鱼豉油', amount: '2 勺' },
    ],
    steps: [
      '鱼洗净擦干，两面各划两刀，鱼身下垫两根筷子让蒸汽通过。',
      '盘底铺姜片和葱段，水开后上锅，大火蒸八分钟。',
      '倒掉盘里的腥水，铺上新鲜葱丝，淋两勺蒸鱼豉油。',
      '热锅烧一勺油到冒烟，浇在葱丝上，听到响声即可。',
    ],
    createdAt: t('2026-11-14'),
    updatedAt: t('2026-11-14'),
  },
  {
    id: 'recipe-02',
    title: '蒜蓉西兰花',
    categoryId: 'cat-veg',
    description: '十分钟能上桌的青菜。',
    notes: '焯水加一点盐，颜色更绿。',
    dishId: 'dish-05',
    ingredients: [
      { name: '西兰花', amount: '1 颗' },
      { name: '大蒜', amount: '5 瓣' },
      { name: '盐', amount: '适量' },
    ],
    steps: [
      '西兰花掰小朵，淡盐水泡五分钟，冲洗干净。',
      '水开加半勺盐，西兰花焯一分钟捞出沥干。',
      '蒜末冷油下锅，小火炒到微黄，倒入西兰花大火翻三十秒。',
    ],
    createdAt: t('2026-11-11'),
    updatedAt: t('2026-11-11'),
  },
  {
    id: 'recipe-03',
    title: '番茄炒蛋',
    categoryId: 'cat-staple',
    description: '还没上架的一道菜，先记着做法。',
    notes: '',
    dishId: null,
    ingredients: [
      { name: '番茄', amount: '2 个' },
      { name: '鸡蛋', amount: '3 个' },
      { name: '白糖', amount: '1 小勺' },
    ],
    steps: [
      '鸡蛋加一点盐打散，热油炒到刚凝固就盛出。',
      '番茄切块下锅，炒出沙，加糖和一点水。',
      '倒回鸡蛋，翻匀收汁，撒葱花。',
    ],
    createdAt: t('2026-11-30'),
    updatedAt: t('2026-11-30'),
  },
];

const comments: Comment[] = [
  {
    id: 'comment-01',
    dishId: 'dish-01',
    userId: 'user-mom',
    nickname: '妈妈',
    body: '冰糖再少一点更好吃，今天这锅略甜。',
    createdAt: '2026-11-29T11:20:00.000Z',
  },
  {
    id: 'comment-02',
    dishId: 'dish-01',
    userId: 'user-dad',
    nickname: '爸爸',
    body: '炖得够烂，拌饭一绝。下次多留点汤汁。',
    createdAt: '2026-11-30T10:05:00.000Z',
  },
  {
    id: 'comment-03',
    dishId: 'dish-02',
    userId: 'user-mom',
    nickname: '妈妈',
    body: '八分钟刚刚好，鱼肉很嫩。',
    createdAt: '2026-11-28T09:40:00.000Z',
  },
];

const settings: SupportSettings = {
  wechatQrUrl: './support/wechat.jpg',
  alipayQrUrl: './support/alipay.jpg',
  note: '家里的菜单一直免费，觉得好用可以请我喝杯咖啡。',
};

export function createSeed(): Seed {
  return {
    settings: { ...settings },
    categories: categories.map((c) => ({ ...c })),
    dishes: dishes.map((d) => ({ ...d })),
    comments: comments.map((c) => ({ ...c })),
    recipes: recipes.map((r) => ({
      ...r,
      ingredients: r.ingredients.map((i) => ({ ...i })),
      steps: [...r.steps],
    })),
  };
}
