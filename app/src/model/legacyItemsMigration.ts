import {
  DEFAULT_ITEM_CATEGORIES,
  ITEM_TITLE_MAX,
  SET_NAME_MAX,
  type Item,
  type ItemCategory,
  type ItemSet,
  type ItemsState
} from './item';

/**
 * 一次性迁移：把上一版的「check 集 + 每日打卡」与更早的「一级/二级清单」转成条目。
 *
 * - 旧 check 集 → 清单集
 * - 旧 check → 条目（保留标题、图标、类别、完成日）
 * - 旧 check 的多天记录无法映射成一次性条目，只取最近一次完成日
 */

function readString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function latestDay(days: unknown): string | undefined {
  if (!days || typeof days !== 'object') {
    return undefined;
  }
  const valid = Object.keys(days as Record<string, unknown>)
    .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))
    .sort();
  return valid[valid.length - 1];
}

function uid(prefix: string, seed: number): string {
  return `${prefix}_mig_${seed.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function migrateCheckUnitsToItems(
  unitsRaw: unknown,
  logsRaw: unknown
): ItemsState | null {
  if (!unitsRaw || typeof unitsRaw !== 'object') {
    return null;
  }
  const units = unitsRaw as Record<string, unknown>;
  const logs =
    logsRaw && typeof logsRaw === 'object'
      ? (logsRaw as Record<string, unknown>)
      : {};

  const categories: ItemCategory[] = [];
  const seenCategories = new Set<string>();
  for (const entry of Array.isArray(units.categories) ? units.categories : []) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const category = entry as Record<string, unknown>;
    const name = readString(category.name, 10);
    if (!name) {
      continue;
    }
    let id = readString(category.id, 64) || uid('cat', categories.length + 1);
    if (seenCategories.has(id)) {
      id = uid('cat', categories.length + 1);
    }
    seenCategories.add(id);
    categories.push({ id, name, icon: readString(category.icon, 8) || '🗂' });
  }
  if (categories.length === 0) {
    categories.push(...DEFAULT_ITEM_CATEGORIES.map((category) => ({ ...category })));
  }

  const sets: ItemSet[] = [];
  const items: Item[] = [];
  const seenSets = new Set<string>();
  let setIndex = 0;
  for (const entry of Array.isArray(units.sets) ? units.sets : []) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const legacySet = entry as Record<string, unknown>;
    const name = readString(legacySet.name, SET_NAME_MAX);
    if (!name) {
      continue;
    }
    setIndex += 1;
    let setId = readString(legacySet.id, 64) || uid('set', setIndex);
    if (seenSets.has(setId)) {
      setId = uid('set', setIndex);
    }
    seenSets.add(setId);
    const categoryId = readString(legacySet.categoryId, 64);
    sets.push({
      id: setId,
      name,
      icon: readString(legacySet.icon, 8) || '📚',
      createdAt:
        typeof legacySet.createdAt === 'string' && legacySet.createdAt
          ? legacySet.createdAt
          : new Date().toISOString()
    });
    for (const rawCheck of Array.isArray(legacySet.checks) ? legacySet.checks : []) {
      if (!rawCheck || typeof rawCheck !== 'object') {
        continue;
      }
      const check = rawCheck as Record<string, unknown>;
      const title = readString(check.title, ITEM_TITLE_MAX);
      if (!title) {
        continue;
      }
      const checkId = readString(check.id, 64) || uid('item', items.length + 1);
      const doneDay = latestDay(logs[checkId]);
      items.push({
        id: checkId,
        title,
        categoryIds: categoryId && seenCategories.has(categoryId) ? [categoryId] : [],
        setId,
        ...(doneDay ? { doneDay } : {}),
        icon: readString(check.icon, 8) || undefined,
        createdAt:
          typeof legacySet.createdAt === 'string' && legacySet.createdAt
            ? legacySet.createdAt
            : new Date().toISOString()
      });
    }
  }

  if (sets.length === 0 && items.length === 0) {
    return null;
  }
  return { categories, sets, items };
}

/** 更早的 customPlans.v2：每份旧清单 → 清单集，旧二级清单 → 条目。 */
export function migrateCustomPlansToItems(plansRaw: unknown): ItemsState | null {
  if (!Array.isArray(plansRaw) || plansRaw.length === 0) {
    return null;
  }
  const categories = DEFAULT_ITEM_CATEGORIES.map((category) => ({ ...category }));
  const sets: ItemSet[] = [];
  const items: Item[] = [];
  let index = 0;
  for (const entry of plansRaw) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const state = entry as Record<string, unknown>;
    const plan =
      state.plan && typeof state.plan === 'object'
        ? (state.plan as Record<string, unknown>)
        : null;
    if (!plan) {
      continue;
    }
    const name = readString(plan.title, SET_NAME_MAX) || '我的清单集';
    index += 1;
    const setId = readString(plan.id, 64) || uid('set', index);
    sets.push({
      id: setId,
      name,
      icon: readString(plan.icon, 8) || '📚',
      createdAt: new Date().toISOString()
    });
    const seen = new Set<string>();
    for (const rawSkill of Array.isArray(plan.skills) ? plan.skills : []) {
      if (!rawSkill || typeof rawSkill !== 'object') {
        continue;
      }
      const skill = rawSkill as Record<string, unknown>;
      const title = readString(skill.name, ITEM_TITLE_MAX);
      if (!title || seen.has(title)) {
        continue;
      }
      seen.add(title);
      items.push({
        id: uid('item', items.length + 1),
        title,
        categoryIds: [],
        setId,
        icon: readString(skill.icon, 8) || undefined,
        createdAt: new Date().toISOString()
      });
    }
  }
  if (sets.length === 0) {
    return null;
  }
  return { categories, sets, items };
}
