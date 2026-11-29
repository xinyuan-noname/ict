import type { CustomPlanState } from '../model/customPlan';
import { tempTaskDone, type TempTask } from '../model/tempTask';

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

export function planEventSid(planId: string): string {
  return `plan:${planId}`;
}

export function tempEventSid(taskId: string): string {
  return `temp:${taskId}`;
}

/**
 * 只把「真正有日期约束的待办」写进日历：
 * - 有合法截止日期、未完成未归档的清单（不再区分重复/截止）
 * - 今天未完成的临时项
 * 没有截止日期的习惯清单不产生日历事件，避免每日刷屏。
 */
export function buildCalendarEvents(
  plans: readonly CustomPlanState[],
  tempTasks: readonly TempTask[],
  today: string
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

  for (const state of plans) {
    const plan = state.plan;
    const id = plan.id?.trim() ?? '';
    if (!id) {
      continue;
    }
    if (plan.completedAt || plan.archivedAt) {
      continue;
    }
    const day = plan.deadline?.trim() ?? '';
    if (!DAY_PATTERN.test(day)) {
      continue;
    }
    const title = plan.title?.trim() ?? '';
    if (!title) {
      continue;
    }
    push({
      sid: planEventSid(id),
      title,
      day,
      description: '清单截止 · 来自 checkism'
    });
  }

  for (const task of tempTasks) {
    if (task.day !== today || tempTaskDone(task)) {
      continue;
    }
    const title = task.title?.trim() ?? '';
    if (!title) {
      continue;
    }
    const note = task.note?.trim() ?? '';
    push({
      sid: tempEventSid(task.id),
      title,
      day: today,
      description: note ? `临时项 · ${note}` : '临时项 · 来自 checkism'
    });
  }

  return events.sort((a, b) => {
    if (a.day !== b.day) {
      return a.day < b.day ? -1 : 1;
    }
    return a.title.localeCompare(b.title, 'zh-Hans-CN');
  });
}
