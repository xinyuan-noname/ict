import { customPlanTitle, type CustomPlanState } from './customPlan';
import {
  CHECK_SET_NAME_MAX,
  CHECK_TITLE_MAX,
  DEFAULT_CATEGORY,
  DEFAULT_CATEGORY_ID,
  createCheck,
  newSetId,
  type Check,
  type CheckSet,
  type CheckUnits
} from './checkUnit';

/**
 * 旧版「一级清单 / 二级清单」→ 新结构的一次性迁移：
 * 每份旧清单变成一个 check 集，旧的二级清单变成一条 check。
 * 旧的阶段进度不是按天打卡，无法可靠折算成历史，因此只保留条目本身。
 */
export function migrateCustomPlansToUnits(
  states: readonly CustomPlanState[]
): CheckUnits | null {
  const sets: CheckSet[] = [];
  for (const state of states) {
    const name = customPlanTitle(state.plan).slice(0, CHECK_SET_NAME_MAX);
    if (!name) {
      continue;
    }
    const seen = new Set<string>();
    const checks: Check[] = [];
    for (const skill of state.plan.skills) {
      const title = skill.name?.trim().slice(0, CHECK_TITLE_MAX) ?? '';
      if (!title || seen.has(title)) {
        continue;
      }
      seen.add(title);
      checks.push(createCheck(title, skill.icon));
    }
    if (checks.length === 0) {
      continue;
    }
    sets.push({
      id: newSetId(),
      name,
      icon: state.plan.icon || '📋',
      categoryId: DEFAULT_CATEGORY_ID,
      checks,
      enabled: true,
      createdAt: new Date().toISOString()
    });
  }
  if (sets.length === 0) {
    return null;
  }
  return { categories: [{ ...DEFAULT_CATEGORY }], sets };
}
