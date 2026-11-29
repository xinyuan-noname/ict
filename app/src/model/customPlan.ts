import { logInterpolate } from './englishChecklist';

export type CustomTargetPeriod = 'day' | 'week' | 'month' | 'quarter';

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
  { key: 'month', label: '按月', hint: '每月汇总一次' },
  { key: 'quarter', label: '按季', hint: '每季度汇总一次' }
];

export function customPeriodLabel(period?: CustomTargetPeriod): string {
  return period === 'week'
    ? '本周'
    : period === 'month'
      ? '本月'
      : period === 'quarter'
        ? '本季'
        : '今日';
}

export function customPeriodUnit(period?: CustomTargetPeriod): string {
  return period === 'week' ? '周' : period === 'month' ? '月' : period === 'quarter' ? '季' : '天';
}

export const CUSTOM_PLAN_METRICS: readonly {
  key: CustomPlanMetric;
  label: string;
  hint: string;
}[] = [
  { key: 'exceed', label: '超过型', hint: '目标越高越好' },
  { key: 'limit', label: '限额型', hint: '在额度内使用' },
  { key: 'completion', label: '完成型', hint: '逐项完成，可拆多个事项或形式' }
];

export function customPlanMetricLabel(metric?: CustomPlanMetric): string {
  if (metric === 'multi') {
    return '完成型';
  }
  return CUSTOM_PLAN_METRICS.find((item) => item.key === metric)?.label ?? '完成型';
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
  /** 超过型按周期自定义份额；limit 也可复用为周期上限。 */
  quotas?: Partial<Record<CustomTargetPeriod, number>>;
  /** 超过型总量目标；null 表示用户主动留空。 */
  totalTarget?: number | null;
  /** 二级清单开关；关闭后不出现在清单/今日，但仍可在设置中编辑。 */
  enabled?: boolean;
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
  /** 每次快速记录一条，支持撤回最后一条。 */
  recordsBySkill?: Record<string, CustomRecord[]>;
}

export interface CustomRecord {
  id: string;
  skill: string;
  day: string;
  count: number;
  at: string;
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

export interface StageMilestone {
  key: string;
  title: string;
  desc: string;
  current: number;
  need: number;
  done: boolean;
  icon: string;
}

const MONTH_NAMES = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'];

/**
 * 有截止日期时为超过/限额型生成阶段性成就：
 * 先给 7 / 14 / 30 / 45 天累计达标，再按自然月给月度成就。
 * 只读 dailyBySkill 与份额，不写额外状态。
 */
export function buildStageMilestones(
  state: CustomPlanState,
  skill: CustomSkill | undefined,
  today: string
): StageMilestone[] {
  if (!skill || !state.plan.deadline) {
    return [];
  }
  const metric = skill.metric ?? state.plan.metric;
  if (metric !== 'exceed' && metric !== 'limit') {
    return [];
  }
  const deadline = dateDay(state.plan.deadline);
  const start = dateDay(today);
  if (Number.isNaN(deadline.getTime()) || Number.isNaN(start.getTime()) || deadline < start) {
    return [];
  }
  const totalDays = Math.floor((deadline.getTime() - start.getTime()) / 86400000) + 1;
  const source = state.dailyBySkill[skill.name] ?? {};
  const standard = Math.max(1, customSkillQuota(skill, 'day') ?? state.targetsBySkill[skill.name] ?? 1);
  const achievedDays = Object.values(source).filter((value) => value >= standard).length;
  const milestones: StageMilestone[] = [];
  const dayLabels: Record<number, string> = { 7: '一周', 14: '两周', 30: '一月', 45: '一月半' };
  for (const days of [7, 14, 30, 45]) {
    if (days > totalDays) {
      continue;
    }
    milestones.push({
      key: `days_${days}`,
      title: `${dayLabels[days]}${skill.name}`,
      desc: `累计 ${days} 天达标`,
      current: Math.min(achievedDays, days),
      need: days,
      done: achievedDays >= days,
      icon: achievedDays >= days ? '🔓' : '🔒'
    });
  }
  const deadlineMonth = deadline.getUTCFullYear() * 12 + deadline.getUTCMonth();
  const startMonth = start.getUTCFullYear() * 12 + start.getUTCMonth();
  for (let cursor = startMonth; cursor <= deadlineMonth; cursor += 1) {
    const year = Math.floor(cursor / 12);
    const month = (cursor % 12) + 1;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const isCurrentMonth = year === start.getUTCFullYear() && month === start.getUTCMonth() + 1;
    const isFutureMonth = new Date(Date.UTC(year, month - 1, lastDay)) < start;
    if (isFutureMonth) {
      continue;
    }
    const elapsedDays = isCurrentMonth ? Math.min(lastDay, start.getUTCDate()) : lastDay;
    let metDays = 0;
    for (let day = 1; day <= elapsedDays; day += 1) {
      const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if ((source[key] ?? 0) >= standard) {
        metDays += 1;
      }
    }
    const done = elapsedDays > 0 && metDays >= elapsedDays;
    milestones.push({
      key: `month_${year}_${month}`,
      title: `${MONTH_NAMES[month - 1]}${skill.name}`,
      desc: `${month} 月达标`,
      current: metDays,
      need: elapsedDays,
      done,
      icon: done ? '🔓' : '🔒'
    });
  }
  return milestones;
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
  // 有截止日期的超过型：把「总量」折算成周期份额，避免总量和周期量混在一起。
  const deadlineDays = ((): number => {
    if (!planWithId.deadline) {
      return 0;
    }
    const end = dateDay(planWithId.deadline);
    const now = new Date();
    const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    if (Number.isNaN(end.getTime()) || end < today) {
      return 0;
    }
    return Math.floor((end.getTime() - today.getTime()) / 86400000) + 1;
  })();
  const normalizedPlan: CustomPlan = {
    ...planWithId,
    skills: planWithId.skills.map((skill) => {
      const metric = skill.metric ?? planWithId.metric;
      if (metric !== 'exceed' || skill.quotas || deadlineDays <= 0 || skill.series.length === 0) {
        return skill;
      }
      const total = Math.max(0, ...skill.series.map((series) => series.end));
      if (total <= 0) {
        return skill;
      }
      const daily = Math.max(1, Math.ceil(total / deadlineDays));
      return {
        ...skill,
        quotas: { day: daily, week: daily * 7, month: daily * 30, quarter: daily * 90 }
      };
    })
  };
  const itemProgress: Record<string, number> = {};
  const itemTargets: Record<string, number> = {};
  const dailyBySkill: Record<string, Record<string, number>> = {};
  const targetsBySkill: Record<string, number> = {};
  const periodsBySkill: Record<string, CustomTargetPeriod> = {};
  const recordsBySkill: Record<string, CustomRecord[]> = {};
  for (const skill of normalizedPlan.skills) {
    dailyBySkill[skill.name] = {};
    recordsBySkill[skill.name] = [];
    const metric = skill.metric ?? normalizedPlan.metric;
    const firstNeed = skill.series[0] ? customSeriesNeeds(skill.series[0])[0] ?? 1 : 1;
    targetsBySkill[skill.name] = metric === 'limit' ? Math.max(1, firstNeed) : 1;
    periodsBySkill[skill.name] = skill.period ?? normalizedPlan.period ?? 'day';
    for (const series of skill.series) {
      const needs = customSeriesNeeds(series);
      needs.forEach((need, index) => {
        const key = `${series.id}_${index + 1}`;
        itemProgress[key] = 0;
        itemTargets[key] = need;
      });
    }
  }
  return {
    plan: normalizedPlan,
    itemProgress,
    itemTargets,
    dailyBySkill,
    targetsBySkill,
    periodsBySkill,
    recordsBySkill
  };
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

export function customPeriodStart(period: CustomTargetPeriod | undefined, today: string): string {
  switch (period) {
    case 'week':
      return startOfWeek(today);
    case 'month':
      return `${today.slice(0, 7)}-01`;
    case 'quarter': {
      const [year, month] = today.split('-').map((part) => Number(part));
      const firstMonth = Math.floor(((month ?? 1) - 1) / 3) * 3 + 1;
      return `${year}-${String(firstMonth).padStart(2, '0')}-01`;
    }
    default:
      return today;
  }
}

/**
 * 按清单周期汇总记录：天=今天，周=本周一至今天，月=本月 1 号至今天，季=本季度首日至今天。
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
  let cursor = customPeriodStart(normalized, today);
  let total = 0;
  while (cursor <= today) {
    total += source[cursor] ?? 0;
    const date = dateDay(cursor);
    date.setUTCDate(date.getUTCDate() + 1);
    cursor = isoDay(date);
  }
  return total;
}

/** 超过型份额：优先取当前周期配置，没配则用按天份额按 7/30/90 天折算。 */
export function customSkillQuota(
  skill: CustomSkill | undefined,
  period: CustomTargetPeriod | undefined
): number | undefined {
  if (!skill) {
    return undefined;
  }
  const normalized = period ?? 'day';
  const exact = skill.quotas?.[normalized];
  if (exact !== undefined && exact > 0) {
    return Math.round(exact);
  }
  const daily = skill.quotas?.day;
  if (daily !== undefined && daily > 0) {
    const multiplier = normalized === 'week' ? 7 : normalized === 'month' ? 30 : normalized === 'quarter' ? 90 : 1;
    return Math.round(daily * multiplier);
  }
  return undefined;
}

/**
 * 洞察趋势：周=本周 7 天；月=本月按周分桶；季=本季度按月分桶。
 * 返回可直接喂给 LineChart 的 labels/values。
 */
export function customPeriodTrend(
  daily: Record<string, number> | undefined,
  period: CustomTargetPeriod,
  today: string
): { labels: string[]; values: number[] } {
  const source = daily ?? {};
  if (period === 'week') {
    const start = startOfWeek(today);
    const labels = ['一', '二', '三', '四', '五', '六', '日'];
    const values: number[] = [];
    for (let index = 0; index < 7; index += 1) {
      const date = dateDay(start);
      date.setUTCDate(date.getUTCDate() + index);
      const key = isoDay(date);
      values.push(key <= today ? source[key] ?? 0 : 0);
    }
    return { labels, values };
  }
  if (period === 'month') {
    const start = `${today.slice(0, 7)}-01`;
    const days = Number(today.slice(8, 10));
    const bucketCount = Math.max(1, Math.ceil(days / 7));
    const labels: string[] = [];
    const values: number[] = [];
    for (let bucket = 0; bucket < bucketCount; bucket += 1) {
      labels.push(`${bucket + 1}周`);
      let total = 0;
      for (let day = bucket * 7 + 1; day <= Math.min(days, bucket * 7 + 7); day += 1) {
        total += source[`${start.slice(0, 8)}${String(day).padStart(2, '0')}`] ?? 0;
      }
      values.push(total);
    }
    return { labels, values };
  }
  // quarter
  const start = customPeriodStart('quarter', today);
  const startMonth = Number(start.slice(5, 7));
  const year = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));
  const todayDay = Number(today.slice(8, 10));
  const labels: string[] = [];
  const values: number[] = [];
  for (let index = 0; index < 3; index += 1) {
    const month = startMonth + index;
    labels.push(`${month}月`);
    if (month > todayMonth) {
      values.push(0);
      continue;
    }
    const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const lastDay = month === todayMonth ? Math.min(lastDayOfMonth, todayDay) : lastDayOfMonth;
    let total = 0;
    for (let day = 1; day <= lastDay; day += 1) {
      total += source[`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`] ?? 0;
    }
    values.push(total);
  }
  return { labels, values };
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
