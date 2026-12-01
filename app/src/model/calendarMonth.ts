// 日历月视图的纯日期计算：周一为一周第一天，固定 6 行 42 格。
// 只用 UTC 日期，避免设备时区把业务日算偏。

export interface CalendarCell {
  /** 业务日 YYYY-MM-DD */
  day: string;
  date: number;
  inMonth: boolean;
  /** 0 = 周一 … 6 = 周日 */
  weekday: number;
}

export const MONTH_WEEKDAYS: readonly string[] = ['一', '二', '三', '四', '五', '六', '日'];

const DAY_MS = 86400000;

export function isValidMonth(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

export function monthOf(day: string): string {
  return day.slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map((part) => Number(part));
  const safeYear = Number.isFinite(year) ? (year as number) : 1970;
  const safeMonth = Number.isFinite(monthNumber) ? (monthNumber as number) : 1;
  const cursor = safeYear * 12 + (safeMonth - 1) + Math.trunc(delta);
  const nextYear = Math.floor(cursor / 12);
  const nextMonth = (cursor % 12) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
}

export function monthTitle(month: string): string {
  const [year, monthNumber] = month.split('-');
  return `${Number(year)}年${Number(monthNumber)}月`;
}

export function daysInMonth(month: string): number {
  const [year, monthNumber] = month.split('-').map((part) => Number(part));
  if (!Number.isFinite(year) || !Number.isFinite(monthNumber)) {
    return 30;
  }
  return new Date(Date.UTC(year as number, monthNumber as number, 0)).getUTCDate();
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** 以周一为起点，补齐上下月日期，固定 42 格。 */
export function monthCells(month: string): CalendarCell[] {
  const [year, monthNumber] = month.split('-').map((part) => Number(part));
  const safeYear = Number.isFinite(year) ? (year as number) : 1970;
  const safeMonth = Number.isFinite(monthNumber) ? (monthNumber as number) : 1;
  const first = new Date(Date.UTC(safeYear, safeMonth - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const start = new Date(first.getTime() - offset * DAY_MS);
  const cells: CalendarCell[] = [];
  for (let index = 0; index < 42; index += 1) {
    const date = new Date(start.getTime() + index * DAY_MS);
    cells.push({
      day: isoDay(date),
      date: date.getUTCDate(),
      inMonth: date.getUTCMonth() === safeMonth - 1,
      weekday: index % 7
    });
  }
  return cells;
}

export function dayLabel(day: string): string {
  const [, month, date] = day.split('-');
  return `${Number(month)}月${Number(date)}日`;
}

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const;

export function weekdayLabel(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return WEEKDAY_LABELS[(date.getUTCDay() + 6) % 7] ?? '';
}

export function isFutureDay(day: string, today: string): boolean {
  return day > today;
}
