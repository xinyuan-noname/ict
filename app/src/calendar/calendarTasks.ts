import type { Item } from '../model/item';

/**
 * 日历事件输入：与原生模块的 JSON 协议一一对应。
 * sid 是稳定标识，原生侧把它写进事件描述首行做增量对账。
 */
export interface CalendarTaskEvent {
  sid: string;
  title: string;
  /** 业务日 YYYY-MM-DD，全天事件 */
  day: string;
  description?: string;
  /** 相对当天 00:00 的提醒分钟数，默认 9:00 */
  alarmMinutes?: number;
}

export const CALENDAR_DEFAULT_ALARM_MINUTES = 9 * 60;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function itemEventSid(itemId: string): string {
  return `item:${itemId}`;
}

/**
 * 只把「有日期且未完成」的条目写进系统日历。
 * 一次性条目完成后不再产生事件；没有计划日的条目不写，避免每日刷屏。
 */
export function buildCalendarEvents(
  items: readonly Item[]
): CalendarTaskEvent[] {
  const events: CalendarTaskEvent[] = [];
  const seen = new Set<string>();
  const push = (event: CalendarTaskEvent): void => {
    if (seen.has(event.sid)) {
      return;
    }
    seen.add(event.sid);
    events.push(event);
  };

  for (const item of items) {
    if (item.doneDay) {
      continue;
    }
    const day = item.dueDay?.trim() ?? '';
    if (!DAY_PATTERN.test(day)) {
      continue;
    }
    const title = item.title?.trim() ?? '';
    if (!title) {
      continue;
    }
    const note = item.note?.trim() ?? '';
    push({
      sid: itemEventSid(item.id),
      title,
      day,
      description: note ? `条目 · ${note}` : '条目 · 来自 checkism'
    });
  }

  return events.sort((a, b) => {
    if (a.day !== b.day) {
      return a.day < b.day ? -1 : 1;
    }
    return a.title.localeCompare(b.title, 'zh-Hans-CN');
  });
}
