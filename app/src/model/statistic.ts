// 统计：默认身高 / 体重 / 饮水 / 运动，可开关；可创建日 / 周 / 季目标。
//
// 数值仍在统计页记录；目标只是「放到条目页里的提醒」，不产生 check 记录。

import { newGoalId } from './item';

export type StatisticKind = 'reach' | 'limit';
export type StatisticPeriod = 'day' | 'week' | 'quarter';
/** 图表时间粒度：日 / 周 / 月 / 季 */
export type StatChartPeriod = StatisticPeriod | 'month';
/** 周/季目标按累计值，还是取区间内最新一次记录 */
export type StatisticAggregate = 'sum' | 'latest';

export interface StatGoal {
  id: string;
  period: StatisticPeriod;
  target: number;
}

export interface Statistic {
  id: string;
  name: string;
  icon: string;
  unit: string;
  kind: StatisticKind;
  aggregate: StatisticAggregate;
  enabled: boolean;
  /** 默认四项统计，只能开关不能删除 */
  builtin?: boolean;
  records: Record<string, number>;
  goals: StatGoal[];
  createdAt?: string;
}

export const STATISTIC_NAME_MAX = 12;
export const STATISTIC_UNIT_MAX = 4;

export const STATISTIC_PERIODS: readonly {
  key: StatisticPeriod;
  label: string;
  goalLabel: string;
  hint: string;
}[] = [
  { key: 'day', label: '今日', goalLabel: '每天', hint: '每天一条提醒' },
  { key: 'week', label: '本周', goalLabel: '每周', hint: '周一至今天累计' },
  { key: 'quarter', label: '本季', goalLabel: '每季', hint: '本季度首日至今天累计' }
];

export const STATISTIC_KIND_LABEL: Record<StatisticKind, string> = {
  reach: '达到',
  limit: '限额'
};

export const STAT_CHART_PERIODS: readonly {
  key: StatChartPeriod;
  label: string;
}[] = [
  { key: 'day', label: '日' },
  { key: 'week', label: '周' },
  { key: 'month', label: '月' },
  { key: 'quarter', label: '季' }
];

export function statChartPeriodLabel(period: StatChartPeriod): string {
  return STAT_CHART_PERIODS.find((entry) => entry.key === period)?.label ?? '日';
}

export const STATISTIC_ICON_CHOICES: readonly string[] = [
  '📏',
  '⚖️',
  '💧',
  '🏃',
  '📖',
  '💰',
  '😴',
  '🧘',
  '🎯',
  '🍎',
  '📱',
  '☕'
];

export interface StatisticSeed {
  key: string;
  id: string;
  name: string;
  icon: string;
  unit: string;
  kind: StatisticKind;
  aggregate: StatisticAggregate;
}

export const DEFAULT_STATISTIC_SEEDS: readonly StatisticSeed[] = [
  { key: 'height', id: 'stat_height', name: '身高', icon: '📏', unit: 'cm', kind: 'reach', aggregate: 'latest' },
  { key: 'weight', id: 'stat_weight', name: '体重', icon: '⚖️', unit: 'kg', kind: 'limit', aggregate: 'latest' },
  { key: 'water', id: 'stat_water', name: '饮水', icon: '💧', unit: 'ml', kind: 'reach', aggregate: 'sum' },
  { key: 'exercise', id: 'stat_exercise', name: '运动', icon: '🏃', unit: '分钟', kind: 'reach', aggregate: 'sum' }
];

export function periodLabel(period: StatisticPeriod): string {
  return STATISTIC_PERIODS.find((item) => item.key === period)?.label ?? '今日';
}

export function periodGoalLabel(period: StatisticPeriod): string {
  return STATISTIC_PERIODS.find((item) => item.key === period)?.goalLabel ?? '每天';
}

export function normalizeTarget(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.max(1, Math.round(value));
}

export function createStatistic(input: {
  name: string;
  icon?: string;
  unit: string;
  kind: StatisticKind;
  aggregate?: StatisticAggregate;
}): Statistic {
  return {
    id: `stat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim().slice(0, STATISTIC_NAME_MAX) || '未命名统计',
    icon: input.icon || '📊',
    unit: input.unit.trim().slice(0, STATISTIC_UNIT_MAX) || '次',
    kind: input.kind,
    aggregate: input.aggregate ?? 'sum',
    enabled: true,
    records: {},
    goals: [],
    createdAt: new Date().toISOString()
  };
}

export function createDefaultStatistics(): Statistic[] {
  return DEFAULT_STATISTIC_SEEDS.map((seed) => ({
    id: seed.id,
    name: seed.name,
    icon: seed.icon,
    unit: seed.unit,
    kind: seed.kind,
    aggregate: seed.aggregate,
    enabled: true,
    builtin: true,
    records: {},
    goals: [],
    createdAt: new Date().toISOString()
  }));
}

function dateDay(value: string): Date | null {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function statPeriodStart(period: StatisticPeriod, today: string): string {
  const date = dateDay(today);
  if (!date) {
    return today;
  }
  if (period === 'week') {
    const weekday = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() - weekday + 1);
    return isoDay(date);
  }
  if (period === 'quarter') {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    const firstMonth = Math.floor((month - 1) / 3) * 3 + 1;
    return `${year}-${String(firstMonth).padStart(2, '0')}-01`;
  }
  return today;
}

export interface PeriodValue {
  value: number;
  hasValue: boolean;
  /** latest 聚合时取到的那一天 */
  day?: string;
}

export function statisticPeriodValue(
  statistic: Statistic,
  period: StatisticPeriod,
  today: string
): PeriodValue {
  const start = statPeriodStart(period, today);
  const days = Object.keys(statistic.records)
    .filter((day) => day >= start && day <= today)
    .sort();
  if (days.length === 0) {
    return { value: 0, hasValue: false };
  }
  if (statistic.aggregate === 'latest') {
    const last = days[days.length - 1];
    if (!last) {
      return { value: 0, hasValue: false };
    }
    return { value: statistic.records[last] ?? 0, hasValue: true, day: last };
  }
  return {
    value: days.reduce((sum, day) => sum + (statistic.records[day] ?? 0), 0),
    hasValue: true,
    day: days[days.length - 1]
  };
}

export function statisticLatestRecord(
  statistic: Statistic,
  today: string
): PeriodValue {
  const days = Object.keys(statistic.records)
    .filter((day) => day <= today)
    .sort();
  if (days.length === 0) {
    return { value: 0, hasValue: false };
  }
  const last = days[days.length - 1];
  if (!last) {
    return { value: 0, hasValue: false };
  }
  return { value: statistic.records[last] ?? 0, hasValue: true, day: last };
}

function addDays(day: string, amount: number): string {
  const date = dateDay(day);
  if (!date) {
    return day;
  }
  date.setUTCDate(date.getUTCDate() + amount);
  return isoDay(date);
}

function monthStart(day: string): string {
  return `${day.slice(0, 8)}01`;
}

function addMonths(day: string, amount: number): string {
  const date = dateDay(day);
  if (!date) {
    return day;
  }
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return isoDay(date);
}

function rangeValue(
  statistic: Statistic,
  start: string,
  end: string
): PeriodValue {
  const days = Object.keys(statistic.records)
    .filter((day) => day >= start && day <= end)
    .sort();
  if (days.length === 0) {
    return { value: 0, hasValue: false };
  }
  if (statistic.aggregate === 'latest') {
    const last = days[days.length - 1];
    if (!last) {
      return { value: 0, hasValue: false };
    }
    return { value: statistic.records[last] ?? 0, hasValue: true, day: last };
  }
  return {
    value: days.reduce((sum, day) => sum + (statistic.records[day] ?? 0), 0),
    hasValue: true,
    day: days[days.length - 1]
  };
}

export interface StatChartBucket {
  key: string;
  label: string;
  start: string;
  end: string;
  value: number;
  hasValue: boolean;
  /** 该桶是否达到 / 未超本周期目标 */
  met?: boolean;
}

const CHART_DEFAULT_COUNT: Record<StatChartPeriod, number> = {
  day: 7,
  week: 6,
  month: 6,
  quarter: 4
};

export function statChartBucketCount(period: StatChartPeriod): number {
  return CHART_DEFAULT_COUNT[period];
}

/** 统计卡片下方的柱状 / 折线数据：按日、周、月、季聚合。 */
export function statisticChartBuckets(
  statistic: Statistic,
  period: StatChartPeriod,
  today: string,
  count = CHART_DEFAULT_COUNT[period]
): StatChartBucket[] {
  const date = dateDay(today);
  if (!date) {
    return [];
  }
  const target =
    period === 'month'
      ? undefined
      : statistic.goals.find((goal) => goal.period === period)?.target;
  const buckets: StatChartBucket[] = [];

  if (period === 'day') {
    for (let offset = count - 1; offset >= 0; offset -= 1) {
      const start = addDays(today, -offset);
      const value = rangeValue(statistic, start, start);
      buckets.push({
        key: start,
        label: String(Number(start.slice(8))),
        start,
        end: start,
        ...value,
        ...(target !== undefined && value.hasValue
          ? {
              met:
                statistic.kind === 'reach'
                  ? value.value >= target
                  : value.value <= target
            }
          : {})
      });
    }
    return buckets;
  }

  if (period === 'week') {
    const weekStart = statPeriodStart('week', today);
    for (let offset = count - 1; offset >= 0; offset -= 1) {
      const start = addDays(weekStart, -7 * offset);
      const end = addDays(start, 6);
      const value = rangeValue(statistic, start, end);
      buckets.push({
        key: start,
        label: `${Number(start.slice(5, 7))}/${Number(start.slice(8))}`,
        start,
        end,
        ...value,
        ...(target !== undefined && value.hasValue
          ? {
              met:
                statistic.kind === 'reach'
                  ? value.value >= target
                  : value.value <= target
            }
          : {})
      });
    }
    return buckets;
  }

  if (period === 'month') {
    const start = monthStart(today);
    for (let offset = count - 1; offset >= 0; offset -= 1) {
      const bucketStart = addMonths(start, -offset);
      const end = addDays(addMonths(bucketStart, 1), -1);
      const value = rangeValue(statistic, bucketStart, end);
      buckets.push({
        key: bucketStart,
        label: `${Number(bucketStart.slice(5, 7))}月`,
        start: bucketStart,
        end,
        ...value
      });
    }
    return buckets;
  }

  const quarterStart = statPeriodStart('quarter', today);
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const bucketStart = addMonths(quarterStart, -3 * offset);
    const end = addDays(addMonths(bucketStart, 3), -1);
    const value = rangeValue(statistic, bucketStart, end);
    buckets.push({
      key: bucketStart,
      label: `Q${Math.floor(Number(bucketStart.slice(5, 7)) / 3) + 1}`,
      start: bucketStart,
      end,
      ...value,
      ...(target !== undefined && value.hasValue
        ? {
            met:
              statistic.kind === 'reach'
                ? value.value >= target
                : value.value <= target
          }
        : {})
    });
  }
  return buckets;
}

export function statChartRangeLabel(period: StatChartPeriod): string {
  const count = CHART_DEFAULT_COUNT[period];
  if (period === 'day') {
    return `最近 ${count} 天`;
  }
  if (period === 'week') {
    return `最近 ${count} 周`;
  }
  if (period === 'month') {
    return `最近 ${count} 个月`;
  }
  return `最近 ${count} 季`;
}

/** 卡片右上角的大数字：累计型显示今天，latest 型显示最新一次。 */
export function statisticDisplayValue(statistic: Statistic, today: string): PeriodValue {
  if (statistic.aggregate === 'latest') {
    return statisticLatestRecord(statistic, today);
  }
  const value = statistic.records[today];
  return typeof value === 'number'
    ? { value, hasValue: true, day: today }
    : { value: 0, hasValue: false, day: today };
}

export interface GoalProgress {
  value: number;
  hasValue: boolean;
  valueDay?: string;
  ratio: number;
  met: boolean;
  target: number;
  gap: number;
}

export function goalProgress(
  statistic: Statistic,
  goal: StatGoal,
  today: string
): GoalProgress {
  const period = statisticPeriodValue(statistic, goal.period, today);
  const met =
    period.hasValue &&
    (statistic.kind === 'limit'
      ? period.value <= goal.target
      : period.value >= goal.target);
  const ratio =
    goal.target > 0 ? Math.min(1, Math.max(0, period.value / goal.target)) : 0;
  const gap =
    statistic.kind === 'limit'
      ? Math.max(0, period.value - goal.target)
      : Math.max(0, goal.target - period.value);
  return {
    value: period.value,
    hasValue: period.hasValue,
    ...(period.day ? { valueDay: period.day } : {}),
    ratio,
    met,
    target: goal.target,
    gap
  };
}

export function goalStatusText(
  statistic: Statistic,
  goal: StatGoal,
  today: string
): string {
  const progress = goalProgress(statistic, goal, today);
  if (!progress.hasValue) {
    return '本周期还没记录';
  }
  if (statistic.kind === 'limit') {
    if (progress.value <= goal.target) {
      return `未超上限 · 还剩 ${Math.round(goal.target - progress.value)} ${statistic.unit}`;
    }
    return `超出 ${Math.round(progress.value - goal.target)} ${statistic.unit}`;
  }
  if (progress.value >= goal.target) {
    return '已达标';
  }
  return `还差 ${Math.round(goal.target - progress.value)} ${statistic.unit}`;
}

export function withStatisticValue(
  statistic: Statistic,
  day: string,
  value: number
): Statistic {
  const next: Record<string, number> = { ...statistic.records };
  const normalized = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (normalized <= 0) {
    delete next[day];
  } else {
    next[day] = normalized;
  }
  return { ...statistic, records: next };
}

/** 同一周期只保留一个目标：再次创建会覆盖。 */
export function withGoal(
  statistic: Statistic,
  period: StatisticPeriod,
  target: number
): Statistic {
  const normalized = normalizeTarget(target);
  const existing = statistic.goals.find((goal) => goal.period === period);
  if (existing) {
    return {
      ...statistic,
      goals: statistic.goals.map((goal) =>
        goal.id === existing.id ? { ...goal, target: normalized } : goal
      )
    };
  }
  return {
    ...statistic,
    goals: [
      ...statistic.goals,
      { id: newGoalId(), period, target: normalized }
    ]
  };
}

export function withoutGoal(statistic: Statistic, goalId: string): Statistic {
  return {
    ...statistic,
    goals: statistic.goals.filter((goal) => goal.id !== goalId)
  };
}

export function goalsOf(statistic: Statistic): StatGoal[] {
  return [...statistic.goals].sort(
    (a, b) =>
      STATISTIC_PERIODS.findIndex((item) => item.key === a.period) -
      STATISTIC_PERIODS.findIndex((item) => item.key === b.period)
  );
}

function normalizeKind(value: unknown): StatisticKind {
  if (value === 'limit' || value === 'daily-limit') {
    return 'limit';
  }
  return 'reach';
}

function normalizePeriod(value: unknown): StatisticPeriod | null {
  return value === 'day' || value === 'week' || value === 'quarter' ? value : null;
}

function normalizeAggregate(value: unknown, name: string): StatisticAggregate {
  if (value === 'latest' || value === 'sum') {
    return value;
  }
  return name === '身高' || name === '体重' ? 'latest' : 'sum';
}

function builtinIndex(name: string): number {
  return DEFAULT_STATISTIC_SEEDS.findIndex((seed) => seed.name === name);
}

export function normalizeStatistics(raw: unknown): Statistic[] {
  const list: Statistic[] = [];
  const seenIds = new Set<string>();
  const source = Array.isArray(raw) ? raw : [];
  for (const entry of source) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const name = typeof record.name === 'string' ? record.name.trim().slice(0, STATISTIC_NAME_MAX) : '';
    if (!name) {
      continue;
    }
    let id =
      typeof record.id === 'string' && record.id
        ? record.id
        : `stat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    if (seenIds.has(id)) {
      id = `stat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }
    seenIds.add(id);

    const records: Record<string, number> = {};
    if (record.records && typeof record.records === 'object') {
      for (const [day, value] of Object.entries(record.records as Record<string, unknown>)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
          continue;
        }
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
          records[day] = value;
        }
      }
    }

    const goals: StatGoal[] = [];
    const usedPeriods = new Set<StatisticPeriod>();
    if (Array.isArray(record.goals)) {
      for (const rawGoal of record.goals) {
        if (!rawGoal || typeof rawGoal !== 'object') {
          continue;
        }
        const goal = rawGoal as Record<string, unknown>;
        const period = normalizePeriod(goal.period);
        if (!period || usedPeriods.has(period)) {
          continue;
        }
        const target =
          typeof goal.target === 'number' && Number.isFinite(goal.target)
            ? normalizeTarget(goal.target)
            : 0;
        if (target <= 0) {
          continue;
        }
        usedPeriods.add(period);
        goals.push({
          id: typeof goal.id === 'string' && goal.id ? goal.id : newGoalId(),
          period,
          target
        });
      }
    } else if (
      typeof record.target === 'number' &&
      Number.isFinite(record.target) &&
      record.target > 0
    ) {
      // v1 只有每日目标
      goals.push({ id: newGoalId(), period: 'day', target: normalizeTarget(record.target) });
    }

    const kind = normalizeKind(record.kind);
    const aggregate = normalizeAggregate(record.aggregate, name);
    list.push({
      id,
      name,
      icon: typeof record.icon === 'string' && record.icon ? record.icon : '📊',
      unit:
        typeof record.unit === 'string' && record.unit
          ? record.unit.slice(0, STATISTIC_UNIT_MAX)
          : '次',
      kind,
      aggregate,
      enabled: record.enabled !== false,
      ...(builtinIndex(name) >= 0 ? { builtin: true } : {}),
      records,
      goals,
      ...(typeof record.createdAt === 'string' && record.createdAt
        ? { createdAt: record.createdAt }
        : {})
    });
  }

  // 补齐默认四项，保证老数据升级后也有完整的默认统计。
  for (const seed of DEFAULT_STATISTIC_SEEDS) {
    if (list.some((statistic) => statistic.name === seed.name)) {
      continue;
    }
    list.push({
      id: seed.id,
      name: seed.name,
      icon: seed.icon,
      unit: seed.unit,
      kind: seed.kind,
      aggregate: seed.aggregate,
      enabled: true,
      builtin: true,
      records: {},
      goals: [],
      createdAt: new Date().toISOString()
    });
  }

  return list.sort((a, b) => {
    const aIndex = builtinIndex(a.name);
    const bIndex = builtinIndex(b.name);
    if (aIndex >= 0 && bIndex >= 0) {
      return aIndex - bIndex;
    }
    if (aIndex >= 0) {
      return -1;
    }
    if (bIndex >= 0) {
      return 1;
    }
    return (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
  });
}
