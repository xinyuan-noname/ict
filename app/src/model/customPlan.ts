import { logInterpolate } from './englishChecklist';

export type CustomTargetPeriod = 'day' | 'week' | 'month';

/** 兼容旧数据：新 UI 不再使用重复/截止模式，统一用可选截止日期。 */
export type CustomPlanMode = 'recurring' | 'deadline';

export type CustomPlanMetric = 'exceed' | 'limit' | 'completion' | 'multi';

export const CUSTOM_PERIODS: readonly {
  key: CustomTargetPeriod;
  label: string;
  hint: string;
}[] = [
  { key: 'day', label: '按天', hint: '每天检查一次' },
  { key: 'week', label: '按周', hint: '每周汇总一次' },
  { key: 'month', label: '按月', hint: '每月汇总一次' }
];

export function customPeriodLabel(period?: CustomTargetPeriod): string {
  return period === 'week' ? '本周' : period === 'month' ? '本月' : '今日';
}

export function customPeriodUnit(period?: CustomTargetPeriod): string {
  return period === 'week' ? '周' : period === 'month' ? '月' : '天';
}

export const CUSTOM_PLAN_METRICS: readonly {
  key: CustomPlanMetric;
  label: string;
  hint: string;
}[] = [
  { key: 'exceed', label: '超过型', hint: '目标越高越好' },
  { key: 'limit', label: '限额型', hint: '在额度内使用' },
  { key: 'completion', label: '单一完成型', hint: '逐项完成一次' },
  { key: 'multi', label: '多形式完成型', hint: '多种形式分别完成' }
];

export function customPlanMetricLabel(metric?: CustomPlanMetric): string {
  return CUSTOM_PLAN_METRICS.find((item) => item.key === metric)?.label ?? '单一完成型';
}

const GENERIC_TITLES = ['我的清单', '自定义', '自定义清单', '我的自定义清单'];

export function customPlanTitle(plan: Pick<CustomPlan, 'title' | 'skills'>): string {
  const title = plan.title?.trim();
  const generic = (value: string): boolean =>
    GENERIC_TITLES.some((item) => value === item || value.includes(item));
  if (title && !generic(title)) {
    return title;
  }
  const skill = plan.skills[0]?.name?.trim();
  const base = skill && !generic(skill) ? skill : '学习';
  return `${base}清单`;
}

export interface CustomSeries {
  id: string;
  name: string;
  desc: string;
  icon: string;
  start: number;
  end: number;
  steps: number;
  pointsStart: number;
  pointsEnd: number;
  /** 执行说明：对象 / 方法 / 步骤 / 完成标准 */
  object?: string;
  method?: string;
  actions?: string[];
  verify?: string;
}

export interface CustomSkill {
  name: string;
  icon: string;
  unit: string;
  metric?: CustomPlanMetric;
  period?: CustomTargetPeriod;
  series: CustomSeries[];
}

export interface CustomPlan {
  id?: string;
  title: string;
  icon: string;
  description: string;
  skills: CustomSkill[];
  /** 新模型不再区分重复/截止；保留字段仅用于读取旧数据。 */
  mode?: CustomPlanMode;
  metric?: CustomPlanMetric;
  /** 清单的检查周期，默认按天。 */
  period?: CustomTargetPeriod;
  /** 可选截止日期；不再要求清单必须是“截止型”。 */
  deadline?: string;
  archivedAt?: string;
  completedAt?: string;
}

export interface CustomPlanState {
  plan: CustomPlan;
  itemProgress: Record<string, number>;
  itemTargets: Record<string, number>;
  dailyBySkill: Record<string, Record<string, number>>;
  targetsBySkill: Record<string, number>;
  periodsBySkill: Record<string, CustomTargetPeriod>;
}

export interface CustomAchievementItem {
  key: string;
  name: string;
  desc: string;
  icon: string;
  points: number;
  progress: number;
  need: number;
  unit: string;
}

const STAGE_NAMES = ['入门', '熟练', '进阶', '高手', '大师', '宗师', '传奇', '巅峰'];

export function customSeriesNeeds(series: CustomSeries): number[] {
  return logInterpolate(series.start, series.end, series.steps);
}

export function createCustomPlanState(plan: CustomPlan): CustomPlanState {
  const planWithId: CustomPlan = {
    ...plan,
    title: customPlanTitle(plan),
    period: plan.period ?? 'day',
    id: plan.id ?? `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
  };
  const itemProgress: Record<string, number> = {};
  const itemTargets: Record<string, number> = {};
  const dailyBySkill: Record<string, Record<string, number>> = {};
  const targetsBySkill: Record<string, number> = {};
  const periodsBySkill: Record<string, CustomTargetPeriod> = {};
  for (const skill of planWithId.skills) {
    dailyBySkill[skill.name] = {};
    const metric = skill.metric ?? planWithId.metric;
    const firstNeed = skill.series[0] ? customSeriesNeeds(skill.series[0])[0] ?? 1 : 1;
    targetsBySkill[skill.name] = metric === 'limit' ? Math.max(1, firstNeed) : 1;
    periodsBySkill[skill.name] = skill.period ?? planWithId.period ?? 'day';
    for (const series of skill.series) {
      const needs = customSeriesNeeds(series);
      needs.forEach((need, index) => {
        const key = `${series.id}_${index + 1}`;
        itemProgress[key] = 0;
        itemTargets[key] = need;
      });
    }
  }
  return { plan: planWithId, itemProgress, itemTargets, dailyBySkill, targetsBySkill, periodsBySkill };
}

function dateDay(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function startOfWeek(day: string): string {
  const date = dateDay(day);
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - weekday + 1);
  return isoDay(date);
}

/**
 * 按清单周期汇总记录：按天=今天，按周=本周一至今天，按月=本月 1 号至今天。
 * 只读 dailyBySkill，不写入任何额外状态。
 */
export function customPeriodCount(
  daily: Record<string, number> | undefined,
  period: CustomTargetPeriod | undefined,
  today: string
): number {
  const source = daily ?? {};
  const normalized = period ?? 'day';
  if (normalized === 'day') {
    return source[today] ?? 0;
  }
  let cursor = normalized === 'week' ? startOfWeek(today) : `${today.slice(0, 7)}-01`;
  let total = 0;
  while (cursor <= today) {
    total += source[cursor] ?? 0;
    const date = dateDay(cursor);
    date.setUTCDate(date.getUTCDate() + 1);
    cursor = isoDay(date);
  }
  return total;
}

export function customSkillItems(state: CustomPlanState, skillName: string): CustomAchievementItem[] {
  const skill = state.plan.skills.find((item) => item.name === skillName) ?? state.plan.skills[0];
  if (!skill) {
    return [];
  }
  return skill.series.flatMap((series) => {
    const needs = customSeriesNeeds(series);
    return needs.map((need, index) => {
      const key = `${series.id}_${index + 1}`;
      const stage = STAGE_NAMES[index] ?? `${index + 1} 阶`;
      return {
        key,
        name: series.steps <= 1 ? series.name : `${stage} · ${series.name}`,
        desc: series.desc.replace('{need}', String(need)),
        icon: series.icon || skill.icon,
        points: series.pointsStart + Math.round(((series.pointsEnd - series.pointsStart) * index) / Math.max(1, series.steps - 1)),
        progress: state.itemProgress[key] ?? 0,
        need: state.itemTargets[key] ?? need,
        unit: skill.unit
      };
    });
  });
}
