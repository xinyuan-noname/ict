// 条目（一次性任务）、清单（项目拆分）与类别。
//
// 结构：
//   类别（条目可多选） ── 条目 ── 清单（可选归属）
//
// 条目完成后钉在 doneDay 上；日历按 doneDay 回看，也可按 dueDay 计划。

export interface ItemCategory {
  id: string;
  name: string;
  icon: string;
}

/** 清单：把一个较大的目标拆成若干一次性条目，例如 12 章的笔记/例题/错题。 */
export interface ItemSet {
  id: string;
  name: string;
  icon: string;
  description?: string;
  /** 清单共享的条目类别；清单里的条目会带上它 */
  categoryId?: string;
  /** 完成时间 YYYY-MM-DD；过了这一天清单与条目不再出现在条目/日历 */
  deadline?: string;
  createdAt?: string;
}

export type ItemSlot = 'morning' | 'afternoon' | 'evening' | 'anytime';

export const ITEM_SLOTS: readonly {
  key: ItemSlot;
  label: string;
  short: string;
}[] = [
  { key: 'morning', label: '早上', short: '早' },
  { key: 'afternoon', label: '下午', short: '午' },
  { key: 'evening', label: '晚上', short: '晚' },
  { key: 'anytime', label: '全天', short: '全' }
];

export function itemSlot(item: Item): ItemSlot {
  return item.slot ?? 'anytime';
}

export function slotLabel(slot: ItemSlot | undefined): string {
  return ITEM_SLOTS.find((entry) => entry.key === (slot ?? 'anytime'))?.label ?? '全天';
}

export interface Item {
  id: string;
  title: string;
  icon?: string;
  /** 一个条目可以有多个类别 */
  categoryIds: string[];
  /** 可选归属清单 */
  setId?: string;
  /** Markdown 导入的分组标题路径，例如 ["阅读成就（读）", "每日"] */
  sectionPath?: string[];
  /** 安排日期：只有这些天出现在条目页；清单条目未安排则不出现 */
  scheduleDays?: string[];
  /** 安排时段 */
  slot?: ItemSlot;
  /** 计划日 YYYY-MM-DD */
  dueDay?: string;
  /** 完成日 YYYY-MM-DD；为空表示未完成 */
  doneDay?: string;
  note?: string;
  createdAt: string;
}

export interface ItemsState {
  categories: ItemCategory[];
  sets: ItemSet[];
  items: Item[];
}

export const ITEM_TITLE_MAX = 60;
export const SET_NAME_MAX = 20;
export const CATEGORY_NAME_MAX = 10;

export const ITEM_ICON_CHOICES: readonly string[] = [
  '✅',
  '📌',
  '📝',
  '📖',
  '🧮',
  '💼',
  '🧹',
  '🌱',
  '🎯',
  '💡',
  '🔧',
  '🎨'
];

export const SET_ICON_CHOICES: readonly string[] = [
  '📚',
  '🗂',
  '💼',
  '🎯',
  '🧩',
  '🏗️',
  '🧪',
  '🎨',
  '🏃',
  '🌱'
];

export const CATEGORY_ICON_CHOICES: readonly string[] = [
  '💼',
  '📚',
  '🌱',
  '🎯',
  '🧹',
  '🏃',
  '🎨',
  '🧪',
  '💡',
  '🗂'
];

export const DEFAULT_ITEM_CATEGORIES: readonly ItemCategory[] = [
  { id: 'cat_work', name: '工作', icon: '💼' },
  { id: 'cat_study', name: '学习', icon: '📚' },
  { id: 'cat_life', name: '生活', icon: '🌱' }
];

let idSeed = 0;

function newId(prefix: string): string {
  idSeed += 1;
  return `${prefix}_${Date.now().toString(36)}_${idSeed.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function newItemId(): string {
  return newId('item');
}

export function newSetId(): string {
  return newId('set');
}

export function newCategoryId(): string {
  return newId('cat');
}

export function newGoalId(): string {
  return newId('goal');
}

function readString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function validDay(value: unknown): string | undefined {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

export function createItem(input: {
  title: string;
  categoryIds?: readonly string[];
  setId?: string;
  sectionPath?: readonly string[];
  scheduleDays?: readonly string[];
  slot?: ItemSlot;
  dueDay?: string;
  doneDay?: string;
  note?: string;
  icon?: string;
}): Item {
  const sectionPath = (input.sectionPath ?? [])
    .map((part) => part.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 4);
  const scheduleDays = [...new Set(input.scheduleDays ?? [])]
    .filter(Boolean)
    .sort()
    .slice(0, 60);
  return {
    id: newItemId(),
    title: input.title.trim().slice(0, ITEM_TITLE_MAX) || '未命名条目',
    categoryIds: [...new Set(input.categoryIds ?? [])],
    ...(sectionPath.length > 0 ? { sectionPath } : {}),
    ...(scheduleDays.length > 0 ? { scheduleDays } : {}),
    ...(scheduleDays.length > 0 ? { slot: input.slot ?? 'anytime' } : {}),
    ...(input.setId ? { setId: input.setId } : {}),
    ...(input.dueDay ? { dueDay: input.dueDay } : {}),
    ...(input.doneDay ? { doneDay: input.doneDay } : {}),
    ...(input.note ? { note: input.note } : {}),
    ...(input.icon ? { icon: input.icon } : {}),
    createdAt: new Date().toISOString()
  };
}

export function createItemSet(input: {
  name: string;
  icon: string;
  description?: string;
  categoryId?: string;
  deadline?: string;
}): ItemSet {
  return {
    id: newSetId(),
    name: input.name.trim().slice(0, SET_NAME_MAX) || '未命名清单',
    icon: input.icon || '📚',
    ...(input.description ? { description: input.description.slice(0, 80) } : {}),
    ...(input.categoryId ? { categoryId: input.categoryId } : {}),
    ...(input.deadline ? { deadline: input.deadline } : {}),
    createdAt: new Date().toISOString()
  };
}

export function createItemCategory(name: string, icon: string): ItemCategory {
  return {
    id: newCategoryId(),
    name: name.trim().slice(0, CATEGORY_NAME_MAX) || '未命名类别',
    icon: icon || '🗂'
  };
}

export function createDefaultItemsState(): ItemsState {
  return {
    categories: DEFAULT_ITEM_CATEGORIES.map((category) => ({ ...category })),
    sets: [],
    items: []
  };
}

export function withItemDone(item: Item, day: string, done: boolean): Item {
  if (done) {
    if (item.doneDay === day) {
      return item;
    }
    return { ...item, doneDay: day };
  }
  if (!item.doneDay) {
    return item;
  }
  const next = { ...item };
  delete next.doneDay;
  return next;
}

export function toggleItemDone(item: Item, day: string): Item {
  return withItemDone(item, day, !item.doneDay);
}

export function itemCategories(
  state: ItemsState,
  item: Item
): ItemCategory[] {
  return item.categoryIds.flatMap((id) => {
    const category = state.categories.find((entry) => entry.id === id);
    return category ? [category] : [];
  });
}

export function categoryById(
  state: ItemsState,
  categoryId: string
): ItemCategory | undefined {
  return state.categories.find((category) => category.id === categoryId);
}

export function setById(state: ItemsState, setId: string): ItemSet | undefined {
  return state.sets.find((set) => set.id === setId);
}

export function itemsOfSet(state: ItemsState, setId: string): Item[] {
  return state.items.filter((item) => item.setId === setId);
}

export interface ItemSectionGroup {
  key: string;
  /** 展示用标题，空字符串表示未分组 */
  title: string;
  path: string[];
  items: Item[];
}

/** 按 Markdown 导入的分组路径聚合，保持第一次出现的顺序。 */
export function groupItemsBySection(items: readonly Item[]): ItemSectionGroup[] {
  const groups: ItemSectionGroup[] = [];
  const index = new Map<string, number>();
  for (const item of items) {
    const path = item.sectionPath ?? [];
    const key = path.join('\u0001');
    let position = index.get(key);
    if (position === undefined) {
      position = groups.length;
      index.set(key, position);
      groups.push({ key, title: path.join(' / '), path, items: [] });
    }
    groups[position]?.items.push(item);
  }
  return groups;
}

export function countItemsOfSet(state: ItemsState, setId: string): {
  done: number;
  total: number;
} {
  const items = state.items.filter((item) => item.setId === setId);
  return {
    done: items.filter((item) => Boolean(item.doneDay)).length,
    total: items.length
  };
}

export function itemsForCategory(items: readonly Item[], categoryId: string): Item[] {
  return itemsForCategories(items, categoryId ? [categoryId] : []);
}

/** 多选类别：取并集；`__none__` 表示未分类。 */
export function itemsForCategories(
  items: readonly Item[],
  categoryIds: readonly string[]
): Item[] {
  const selected = new Set(categoryIds);
  if (selected.size === 0) {
    return [...items];
  }
  const includeUncategorized = selected.has('__none__');
  return items.filter(
    (item) =>
      item.categoryIds.some((id) => selected.has(id)) ||
      (includeUncategorized && item.categoryIds.length === 0)
  );
}

/** 清单完成时间当天仍有效；过了这一天视为已结束。 */
export function isSetActive(set: ItemSet, today: string): boolean {
  return !set.deadline || today <= set.deadline;
}

/** 条目是否仍应出现在条目 / 日历：未归属清单，或所属清单未结束。 */
export function isItemActive(
  item: Item,
  sets: readonly ItemSet[],
  today: string
): boolean {
  if (!item.setId) {
    return true;
  }
  const set = sets.find((entry) => entry.id === item.setId);
  return set ? isSetActive(set, today) : false;
}

export function activeItems(state: ItemsState, today: string): Item[] {
  return state.items.filter((item) => isItemActive(item, state.sets, today));
}

/** 条目是否在指定日出现在条目页：清单条目必须安排到该日。 */
export function visibleInItemsOn(item: Item, day: string): boolean {
  if (item.scheduleDays && item.scheduleDays.length > 0) {
    if (!item.scheduleDays.includes(day)) {
      return false;
    }
    return !item.doneDay || item.doneDay === day;
  }
  if (item.setId) {
    return false;
  }
  return true;
}

export function itemsVisibleOn(items: readonly Item[], day: string): Item[] {
  return items.filter((item) => visibleInItemsOn(item, day));
}

/** 日历某天安排到的条目（未完成）。 */
export function scheduledOn(items: readonly Item[], day: string): Item[] {
  return items.filter(
    (item) => !item.doneDay && Boolean(item.scheduleDays?.includes(day))
  );
}

export function scheduleText(item: Item): string {
  const days = item.scheduleDays ?? [];
  if (days.length === 0) {
    return '';
  }
  const label = (day: string): string =>
    `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`;
  const shown = days.slice(0, 3).map(label).join('、');
  const suffix = days.length > 3 ? ` 等 ${days.length} 天` : '';
  return `${shown}${suffix} · ${slotLabel(item.slot)}`;
}

/** 未完成且计划日 / 安排日已全部过去。 */
export function overdueItems(items: readonly Item[], today: string): Item[] {
  return items.filter((item) => {
    if (item.doneDay) {
      return false;
    }
    if (item.dueDay && item.dueDay < today) {
      return true;
    }
    const days = item.scheduleDays ?? [];
    return days.length > 0 && days.every((day) => day < today);
  });
}

/** 未完成在前；计划日近的在前；已完成按完成日倒序。 */
export function sortItems(items: readonly Item[]): Item[] {
  return [...items].sort((a, b) => {
    const aDone = a.doneDay ? 1 : 0;
    const bDone = b.doneDay ? 1 : 0;
    if (aDone !== bDone) {
      return aDone - bDone;
    }
    if (aDone === 0) {
      const aDue = a.dueDay ?? '9999-99-99';
      const bDue = b.dueDay ?? '9999-99-99';
      if (aDue !== bDue) {
        return aDue < bDue ? -1 : 1;
      }
      return b.createdAt.localeCompare(a.createdAt);
    }
    const aDay = a.doneDay ?? '';
    const bDay = b.doneDay ?? '';
    if (aDay !== bDay) {
      return bDay < aDay ? -1 : 1;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function completedOn(items: readonly Item[], day: string): Item[] {
  return items.filter((item) => item.doneDay === day);
}

export function plannedOn(items: readonly Item[], day: string): Item[] {
  return items.filter((item) => item.dueDay === day && !item.doneDay);
}

export function monthCompletedByDay(
  items: readonly Item[],
  month: string
): Record<string, number> {
  const prefix = `${month}-`;
  const result: Record<string, number> = {};
  for (const item of items) {
    if (item.doneDay && item.doneDay.startsWith(prefix)) {
      result[item.doneDay] = (result[item.doneDay] ?? 0) + 1;
    }
  }
  return result;
}

export function completedDays(items: readonly Item[]): Set<string> {
  return new Set(items.flatMap((item) => (item.doneDay ? [item.doneDay] : [])));
}

/** 连续完成天数：从今天往前数，只要当天完成过任意条目就 +1。 */
export function completionStreak(items: readonly Item[], today: string): number {
  const days = completedDays(items);
  let cursor = today;
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    const date = new Date(`${cursor}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - 1);
    cursor = date.toISOString().slice(0, 10);
  }
  return streak;
}

export function itemSummary(items: readonly Item[], today: string): {
  total: number;
  open: number;
  done: number;
  todayDone: number;
} {
  return {
    total: items.length,
    open: items.filter((item) => !item.doneDay).length,
    done: items.filter((item) => Boolean(item.doneDay)).length,
    todayDone: items.filter((item) => item.doneDay === today).length
  };
}

export function removeCategory(items: readonly Item[], categoryId: string): Item[] {
  return items.map((item) =>
    item.categoryIds.includes(categoryId)
      ? { ...item, categoryIds: item.categoryIds.filter((id) => id !== categoryId) }
      : item
  );
}

/** 删除清单时，清单里的条目一并删除。 */
export function deleteSetWithItems(state: ItemsState, setId: string): ItemsState {
  return {
    categories: state.categories,
    sets: state.sets.filter((set) => set.id !== setId),
    items: state.items.filter((item) => item.setId !== setId)
  };
}

export function normalizeItemsState(raw: unknown): ItemsState {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const categories: ItemCategory[] = [];
  const seenCategories = new Set<string>();
  for (const entry of Array.isArray(record.categories) ? record.categories : []) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const category = entry as Record<string, unknown>;
    const name = readString(category.name, CATEGORY_NAME_MAX);
    if (!name) {
      continue;
    }
    let id = readString(category.id, 64) || newCategoryId();
    if (seenCategories.has(id)) {
      id = newCategoryId();
    }
    seenCategories.add(id);
    categories.push({
      id,
      name,
      icon: readString(category.icon, 8) || '🗂'
    });
  }
  if (categories.length === 0) {
    categories.push(...DEFAULT_ITEM_CATEGORIES.map((category) => ({ ...category })));
  }

  const sets: ItemSet[] = [];
  const seenSets = new Set<string>();
  for (const entry of Array.isArray(record.sets) ? record.sets : []) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const set = entry as Record<string, unknown>;
    const name = readString(set.name, SET_NAME_MAX);
    if (!name) {
      continue;
    }
    let id = readString(set.id, 64) || newSetId();
    if (seenSets.has(id)) {
      id = newSetId();
    }
    seenSets.add(id);
    const categoryId = readString(set.categoryId, 64);
    const deadline = validDay(set.deadline);
    sets.push({
      id,
      name,
      icon: readString(set.icon, 8) || '📚',
      ...(readString(set.description, 80)
        ? { description: readString(set.description, 80) }
        : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(deadline ? { deadline } : {}),
      ...(typeof set.createdAt === 'string' && set.createdAt
        ? { createdAt: set.createdAt }
        : {})
    });
  }

  const categoryIds = new Set(categories.map((category) => category.id));
  const normalizedSets = sets.map((set) => {
    if (set.categoryId && !categoryIds.has(set.categoryId)) {
      const next = { ...set };
      delete next.categoryId;
      return next;
    }
    return set;
  });
  const setIds = new Set(normalizedSets.map((set) => set.id));
  const items: Item[] = [];
  const seenItems = new Set<string>();
  for (const entry of Array.isArray(record.items) ? record.items : []) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const item = entry as Record<string, unknown>;
    const title = readString(item.title, ITEM_TITLE_MAX);
    if (!title) {
      continue;
    }
    let id = readString(item.id, 64) || newItemId();
    if (seenItems.has(id)) {
      id = newItemId();
    }
    seenItems.add(id);
    const rawCategoryIds = Array.isArray(item.categoryIds) ? item.categoryIds : [];
    const categoryList = [...new Set(rawCategoryIds)]
      .filter((value): value is string => typeof value === 'string')
      .filter((value) => categoryIds.has(value));
    const setId = readString(item.setId, 64);
    const dueDay = validDay(item.dueDay);
    const doneDay = validDay(item.doneDay);
    const note = readString(item.note, 120);
    const icon = readString(item.icon, 8);
    const sectionPath = (Array.isArray(item.sectionPath) ? item.sectionPath : [])
      .filter((value): value is string => typeof value === 'string')
      .map((value) => value.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 4);
    const scheduleDays = [...new Set(
      (Array.isArray(item.scheduleDays) ? item.scheduleDays : [])
        .map((value) => validDay(value))
        .filter((value): value is string => Boolean(value))
    )]
      .sort()
      .slice(0, 60);
    const slot =
      typeof item.slot === 'string' && ITEM_SLOTS.some((entry) => entry.key === item.slot)
        ? (item.slot as ItemSlot)
        : 'anytime';
    items.push({
      id,
      title,
      categoryIds: categoryList,
      ...(sectionPath.length > 0 ? { sectionPath } : {}),
      ...(scheduleDays.length > 0 ? { scheduleDays } : {}),
      ...(scheduleDays.length > 0 ? { slot } : {}),
      ...(setId && setIds.has(setId) ? { setId } : {}),
      ...(dueDay ? { dueDay } : {}),
      ...(doneDay ? { doneDay } : {}),
      ...(note ? { note } : {}),
      ...(icon ? { icon } : {}),
      createdAt:
        typeof item.createdAt === 'string' && item.createdAt
          ? item.createdAt
          : new Date().toISOString()
    });
  }

  return { categories, sets: normalizedSets, items };
}
