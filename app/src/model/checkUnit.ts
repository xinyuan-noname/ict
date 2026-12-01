// check 最小单位模型。
//
// 信息架构：
//   check 集分类（只分组） → check 集（清单） → check（最小单位）
//
// 一个 check 只表达「今天做了 / 没做」，不承载次数与目标量。
// 喝水、花销、运动这类需要累计数值的目标，放到「统计」里，不算进今日。

export interface Check {
  id: string;
  /** 一条可勾选的 check，最长 30 字 */
  title: string;
  icon?: string;
}

/** check 集（清单）：本质上就是一个 check 条目集合。 */
export interface CheckSet {
  id: string;
  name: string;
  icon: string;
  categoryId: string;
  checks: Check[];
  /** 关闭后不进入今日，但日历与历史记录保留。 */
  enabled?: boolean;
  createdAt?: string;
}

/** check 集分类：只负责分组，不再像一级清单那样带类型与进度。 */
export interface CheckCategory {
  id: string;
  name: string;
  icon: string;
}

export interface CheckUnits {
  categories: CheckCategory[];
  sets: CheckSet[];
}

/** checkId → 业务日 → 完成次数；只记录已完成的日期，值为 1。 */
export type CheckLogs = Record<string, Record<string, number>>;

export const CHECK_TITLE_MAX = 30;
export const CHECK_SET_NAME_MAX = 16;
export const CATEGORY_NAME_MAX = 10;

export const CHECK_ICON_CHOICES: readonly string[] = [
  '✅',
  '📌',
  '📖',
  '✍️',
  '🧠',
  '🎧',
  '🗣️',
  '💼',
  '🧹',
  '🌱',
  '☀️',
  '🌙',
  '🧘',
  '🎯',
  '💡',
  '🍎'
];

export const CHECK_SET_ICON_CHOICES: readonly string[] = [
  '📋',
  '🌅',
  '📚',
  '💼',
  '🏃',
  '🧘',
  '🎨',
  '🧹',
  '🌱',
  '🎯',
  '💊',
  '🛏️'
];

export const CATEGORY_ICON_CHOICES: readonly string[] = [
  '🗂',
  '🌅',
  '💼',
  '📚',
  '🏃',
  '🧘',
  '🎯',
  '🌱',
  '🧹',
  '🎨'
];

export const DEFAULT_CATEGORY_ID = 'cat_default';

export const DEFAULT_CATEGORY: CheckCategory = {
  id: DEFAULT_CATEGORY_ID,
  name: '日常',
  icon: '🗂'
};

let idSeed = 0;

function newId(prefix: string): string {
  idSeed += 1;
  return `${prefix}_${Date.now().toString(36)}_${idSeed.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function newCheckId(): string {
  return newId('chk');
}

export function newSetId(): string {
  return newId('set');
}

export function newCategoryId(): string {
  return newId('cat');
}

export function createCheck(title: string, icon?: string): Check {
  return {
    id: newCheckId(),
    title: title.trim().slice(0, CHECK_TITLE_MAX) || '未命名 check',
    ...(icon ? { icon } : {})
  };
}

export function createCheckSet(input: {
  name: string;
  icon: string;
  categoryId: string;
  checks?: Check[];
}): CheckSet {
  return {
    id: newSetId(),
    name: input.name.trim().slice(0, CHECK_SET_NAME_MAX) || '未命名 check 集',
    icon: input.icon || '📋',
    categoryId: input.categoryId,
    checks: input.checks ? [...input.checks] : [],
    enabled: true,
    createdAt: new Date().toISOString()
  };
}

export function createCheckCategory(name: string, icon = DEFAULT_CATEGORY.icon): CheckCategory {
  return {
    id: newCategoryId(),
    name: name.trim().slice(0, CATEGORY_NAME_MAX) || '未命名分类',
    icon: icon || DEFAULT_CATEGORY.icon
  };
}

export function createDefaultUnits(): CheckUnits {
  return {
    categories: [{ ...DEFAULT_CATEGORY }],
    sets: []
  };
}

export function isSetEnabled(set: CheckSet): boolean {
  return set.enabled !== false;
}

export function enabledSets(units: CheckUnits): CheckSet[] {
  return units.sets.filter(isSetEnabled);
}

export interface CheckGroup {
  category: CheckCategory;
  sets: CheckSet[];
}

/** 按分类顺序返回有内容的分类分组；今日与日历只渲染已开启的 check 集。 */
export function visibleGroups(units: CheckUnits): CheckGroup[] {
  return units.categories
    .map((category) => ({
      category,
      sets: units.sets.filter((set) => set.categoryId === category.id && isSetEnabled(set))
    }))
    .filter((group) => group.sets.length > 0);
}

export function setsOfCategory(units: CheckUnits, categoryId: string): CheckSet[] {
  return units.sets.filter((set) => set.categoryId === categoryId);
}

export function categoryById(units: CheckUnits, categoryId: string): CheckCategory | undefined {
  return units.categories.find((category) => category.id === categoryId);
}

export function setById(units: CheckUnits, setId: string): CheckSet | undefined {
  return units.sets.find((set) => set.id === setId);
}

export function visibleCheckCount(units: CheckUnits): number {
  return enabledSets(units).reduce((total, set) => total + set.checks.length, 0);
}

export function isCheckDone(logs: CheckLogs, checkId: string, day: string): boolean {
  return (logs[checkId]?.[day] ?? 0) > 0;
}

function writeCheckDone(
  logs: CheckLogs,
  checkId: string,
  day: string,
  done: boolean
): CheckLogs {
  const days = { ...(logs[checkId] ?? {}) };
  if (done) {
    if (days[day] === 1) {
      return logs;
    }
    days[day] = 1;
  } else {
    if (days[day] === undefined) {
      return logs;
    }
    delete days[day];
  }
  const next: CheckLogs = { ...logs };
  if (Object.keys(days).length === 0) {
    delete next[checkId];
  } else {
    next[checkId] = days;
  }
  return next;
}

export function withCheckDone(
  logs: CheckLogs,
  checkId: string,
  day: string,
  done: boolean
): CheckLogs {
  return writeCheckDone(logs, checkId, day, done);
}

export function toggleCheckDone(logs: CheckLogs, checkId: string, day: string): CheckLogs {
  return writeCheckDone(logs, checkId, day, !isCheckDone(logs, checkId, day));
}

export interface DayTotals {
  done: number;
  total: number;
}

export function setsDayTotals(
  sets: readonly CheckSet[],
  logs: CheckLogs,
  day: string
): DayTotals {
  let done = 0;
  let total = 0;
  for (const set of sets) {
    for (const check of set.checks) {
      total += 1;
      if (isCheckDone(logs, check.id, day)) {
        done += 1;
      }
    }
  }
  return { done, total };
}

export function setDayTotals(set: CheckSet, logs: CheckLogs, day: string): DayTotals {
  return setsDayTotals([set], logs, day);
}

/** 日历用：某天完成了哪些 check，按分类顺序返回。 */
export function completedChecksOn(
  units: CheckUnits,
  logs: CheckLogs,
  day: string
): { category: CheckCategory; set: CheckSet; check: Check }[] {
  const result: { category: CheckCategory; set: CheckSet; check: Check }[] = [];
  for (const group of visibleGroups(units)) {
    for (const set of group.sets) {
      for (const check of set.checks) {
        if (isCheckDone(logs, check.id, day)) {
          result.push({ category: group.category, set, check });
        }
      }
    }
  }
  return result;
}

/** 日历月视图用：这个月每天完成了多少条 check。 */
export function monthDoneByDay(
  units: CheckUnits,
  logs: CheckLogs,
  month: string
): Record<string, number> {
  const result: Record<string, number> = {};
  const prefix = `${month}-`;
  for (const set of enabledSets(units)) {
    for (const check of set.checks) {
      const days = logs[check.id];
      if (!days) {
        continue;
      }
      for (const day of Object.keys(days)) {
        if (!day.startsWith(prefix)) {
          continue;
        }
        if ((days[day] ?? 0) > 0) {
          result[day] = (result[day] ?? 0) + 1;
        }
      }
    }
  }
  return result;
}

export function monthDoneTotal(
  units: CheckUnits,
  logs: CheckLogs,
  month: string
): number {
  return Object.values(monthDoneByDay(units, logs, month)).reduce((sum, value) => sum + value, 0);
}

function shiftDay(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return day;
  }
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function hasAnyDone(units: CheckUnits, logs: CheckLogs, day: string): boolean {
  for (const set of enabledSets(units)) {
    for (const check of set.checks) {
      if (isCheckDone(logs, check.id, day)) {
        return true;
      }
    }
  }
  return false;
}

/** 连续打卡天数：从今天往前数，只要当天完成过任意一条 check 就 +1。 */
export function activeStreak(units: CheckUnits, logs: CheckLogs, today: string): number {
  let cursor = today;
  let streak = 0;
  while (hasAnyDone(units, logs, cursor)) {
    streak += 1;
    cursor = shiftDay(cursor, -1);
  }
  return streak;
}

/** 删除 check 集时把它的打卡记录一起清掉，避免日历里出现孤立数据。 */
export function removeSetLogs(set: CheckSet, logs: CheckLogs): CheckLogs {
  return removeChecksLogs(
    logs,
    set.checks.map((check) => check.id)
  );
}

export function removeChecksLogs(logs: CheckLogs, checkIds: readonly string[]): CheckLogs {
  const next: CheckLogs = { ...logs };
  for (const checkId of checkIds) {
    delete next[checkId];
  }
  return next;
}

function readString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** 读取本地数据时做一次结构清洗；坏数据回落到默认分类。 */
export function normalizeCheckUnits(raw: unknown): CheckUnits {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawCategories = Array.isArray(record.categories) ? record.categories : [];
  const categories: CheckCategory[] = [];
  const seenCategories = new Set<string>();
  for (const item of rawCategories) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const category = item as Record<string, unknown>;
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
      icon: readString(category.icon, 8) || DEFAULT_CATEGORY.icon
    });
  }

  const rawSets = Array.isArray(record.sets) ? record.sets : [];
  const sets: CheckSet[] = [];
  const seenSets = new Set<string>();
  const seenChecks = new Set<string>();
  for (const item of rawSets) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const set = item as Record<string, unknown>;
    const name = readString(set.name, CHECK_SET_NAME_MAX);
    if (!name) {
      continue;
    }
    let id = readString(set.id, 64) || newSetId();
    if (seenSets.has(id)) {
      id = newSetId();
    }
    seenSets.add(id);
    const rawChecks = Array.isArray(set.checks) ? set.checks : [];
    const checks: Check[] = [];
    for (const rawCheck of rawChecks) {
      if (!rawCheck || typeof rawCheck !== 'object') {
        continue;
      }
      const check = rawCheck as Record<string, unknown>;
      const title = readString(check.title, CHECK_TITLE_MAX);
      if (!title) {
        continue;
      }
      let checkId = readString(check.id, 64) || newCheckId();
      if (seenChecks.has(checkId)) {
        checkId = newCheckId();
      }
      seenChecks.add(checkId);
      const icon = readString(check.icon, 8);
      checks.push({
        id: checkId,
        title,
        ...(icon ? { icon } : {})
      });
    }
    sets.push({
      id,
      name,
      icon: readString(set.icon, 8) || '📋',
      categoryId: readString(set.categoryId, 64),
      checks,
      enabled: set.enabled !== false,
      ...(typeof set.createdAt === 'string' && set.createdAt ? { createdAt: set.createdAt } : {})
    });
  }

  if (categories.length === 0) {
    if (sets.length === 0) {
      return createDefaultUnits();
    }
    const fallback: CheckCategory = { ...DEFAULT_CATEGORY };
    categories.push(fallback);
  }

  const categoryIds = new Set(categories.map((category) => category.id));
  const normalizedSets = sets.map((set) =>
    categoryIds.has(set.categoryId)
      ? set
      : { ...set, categoryId: categories[0]?.id ?? DEFAULT_CATEGORY_ID }
  );

  return { categories, sets: normalizedSets };
}
