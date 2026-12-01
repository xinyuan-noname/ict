// 统计：每日目标型记录（饮水、运动、花销……）。
//
// 统计与 check 完全分开：它记录数值、有每日目标，但不算进「今日」的 check 完成度。

export type StatisticKind = 'daily-reach' | 'daily-limit';

export interface Statistic {
  id: string;
  name: string;
  icon: string;
  unit: string;
  kind: StatisticKind;
  /** 每日目标（达到型）或每日上限（限额型） */
  target: number;
  /** 业务日 → 当天数值；只记录有数的日期 */
  records: Record<string, number>;
  createdAt?: string;
}

export const STATISTIC_NAME_MAX = 12;
export const STATISTIC_UNIT_MAX = 4;

export const STATISTIC_KINDS: readonly {
  key: StatisticKind;
  label: string;
  hint: string;
}[] = [
  { key: 'daily-reach', label: '每日达到型', hint: '每天达到目标就算达标' },
  { key: 'daily-limit', label: '每日限额型', hint: '每天不超过上限就算达标' }
];

export function statisticKindLabel(kind: StatisticKind): string {
  return STATISTIC_KINDS.find((item) => item.key === kind)?.label ?? '每日达到型';
}

export function normalizeStatisticKind(value: unknown): StatisticKind {
  return value === 'daily-limit' ? 'daily-limit' : 'daily-reach';
}

export interface StatisticPreset {
  name: string;
  icon: string;
  unit: string;
  kind: StatisticKind;
  target: number;
}

/** 新建统计时的常用模板：接住以前的饮水 / 运动 / 花销。 */
export const STATISTIC_PRESETS: readonly StatisticPreset[] = [
  { name: '饮水', icon: '💧', unit: 'ml', kind: 'daily-reach', target: 2000 },
  { name: '运动', icon: '🏃', unit: '分钟', kind: 'daily-reach', target: 30 },
  { name: '花销', icon: '💰', unit: '元', kind: 'daily-limit', target: 100 },
  { name: '阅读', icon: '📖', unit: '页', kind: 'daily-reach', target: 20 },
  { name: '背单词', icon: '🔤', unit: '个', kind: 'daily-reach', target: 30 }
];

export const STATISTIC_ICON_CHOICES: readonly string[] = [
  '💧',
  '🏃',
  '💰',
  '📖',
  '🔤',
  '🍎',
  '😴',
  '🧘',
  '🎯',
  '☕',
  '🚭',
  '📱'
];

let idSeed = 0;

export function newStatisticId(): string {
  idSeed += 1;
  return `stat_${Date.now().toString(36)}_${idSeed.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function createStatistic(input: {
  name: string;
  icon?: string;
  unit: string;
  kind: StatisticKind;
  target: number;
}): Statistic {
  return {
    id: newStatisticId(),
    name: input.name.trim().slice(0, STATISTIC_NAME_MAX) || '未命名统计',
    icon: input.icon || '📊',
    unit: input.unit.trim().slice(0, STATISTIC_UNIT_MAX) || '次',
    kind: input.kind,
    target: normalizeTarget(input.target),
    records: {},
    createdAt: new Date().toISOString()
  };
}

export function normalizeTarget(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.max(1, Math.round(value));
}

export function statisticValue(statistic: Statistic, day: string): number {
  const value = statistic.records[day];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function hasStatisticRecord(statistic: Statistic, day: string): boolean {
  return statistic.records[day] !== undefined;
}

/** 达到型：≥ 目标；限额型：> 0 且 ≤ 上限。 */
export function statisticMet(statistic: Statistic, day: string): boolean {
  const value = statisticValue(statistic, day);
  if (value <= 0) {
    return false;
  }
  return statistic.kind === 'daily-limit' ? value <= statistic.target : value >= statistic.target;
}

export function statisticProgress(statistic: Statistic, day: string): number {
  const target = Math.max(1, statistic.target);
  return Math.min(1, Math.max(0, statisticValue(statistic, day) / target));
}

/** 达到型返回还差多少，限额型返回超出多少（未超出为 0）。 */
export function statisticGap(statistic: Statistic, day: string): number {
  const value = statisticValue(statistic, day);
  if (statistic.kind === 'daily-limit') {
    return Math.max(0, value - statistic.target);
  }
  return Math.max(0, statistic.target - value);
}

export function statisticStatusText(statistic: Statistic, day: string): string {
  const value = statisticValue(statistic, day);
  if (!hasStatisticRecord(statistic, day)) {
    return '今天还没记录';
  }
  if (statistic.kind === 'daily-limit') {
    if (value <= statistic.target) {
      return `未超上限，还剩 ${Math.round(statistic.target - value)} ${statistic.unit}`;
    }
    return `超出 ${Math.round(value - statistic.target)} ${statistic.unit}`;
  }
  if (value >= statistic.target) {
    return '今日已达标';
  }
  return `还差 ${Math.round(statistic.target - value)} ${statistic.unit}`;
}

function shiftDay(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return day;
  }
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/**
 * 当前连续达标天数。
 * 今天还没记录时从昨天开始数，避免早上打开 App 就看到连续中断。
 */
export function statisticStreak(statistic: Statistic, today: string): number {
  let cursor = hasStatisticRecord(statistic, today) ? today : shiftDay(today, -1);
  let streak = 0;
  while (statisticMet(statistic, cursor)) {
    streak += 1;
    cursor = shiftDay(cursor, -1);
  }
  return streak;
}

export interface StatisticTrendPoint {
  day: string;
  /** 只显示日期数字，够 7 个柱状图用 */
  label: string;
  value: number;
  met: boolean;
  recorded: boolean;
}

/** 最近 N 天（含今天）的趋势，按时间正序返回。 */
export function statisticTrend(
  statistic: Statistic,
  today: string,
  days = 7
): StatisticTrendPoint[] {
  const count = Math.max(1, Math.floor(days));
  const points: StatisticTrendPoint[] = [];
  for (let index = count - 1; index >= 0; index -= 1) {
    const day = shiftDay(today, -index);
    points.push({
      day,
      label: day.slice(8),
      value: statisticValue(statistic, day),
      met: statisticMet(statistic, day),
      recorded: hasStatisticRecord(statistic, day)
    });
  }
  return points;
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

export function normalizeStatistics(raw: unknown): Statistic[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: Statistic[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const record = item as Record<string, unknown>;
    const name = typeof record.name === 'string' ? record.name.trim().slice(0, STATISTIC_NAME_MAX) : '';
    if (!name) {
      continue;
    }
    let id = typeof record.id === 'string' && record.id ? record.id : newStatisticId();
    if (seen.has(id)) {
      id = newStatisticId();
    }
    seen.add(id);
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
    result.push({
      id,
      name,
      icon: typeof record.icon === 'string' && record.icon ? record.icon : '📊',
      unit: typeof record.unit === 'string' && record.unit ? record.unit.slice(0, STATISTIC_UNIT_MAX) : '次',
      kind: normalizeStatisticKind(record.kind),
      target:
        typeof record.target === 'number' && Number.isFinite(record.target)
          ? normalizeTarget(record.target)
          : 1,
      records,
      ...(typeof record.createdAt === 'string' && record.createdAt
        ? { createdAt: record.createdAt }
        : {})
    });
  }
  return result;
}
