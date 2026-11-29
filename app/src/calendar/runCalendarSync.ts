import { loadCustomPlanStates } from '../check/customPlanStore';
import { loadTempTasks } from '../check/tempTaskStore';
import { businessToday } from '../model/waterGoal';
import {
  isCalendarSyncSupported,
  requestCalendarPermission,
  syncCalendarEvents
} from '../native/CalendarModule';
import { buildCalendarEvents } from './calendarTasks';
import { loadCalendarSyncState, saveCalendarSyncState } from './calendarSyncStore';

export type CalendarSyncOutcome =
  | { status: 'skipped'; reason: 'disabled' | 'unsupported' }
  | { status: 'denied' }
  | { status: 'ok'; created: number; updated: number; deleted: number; total: number; at: string }
  | { status: 'failed'; message: string };

/**
 * 把本地待办对账进系统日历。
 * 幂等：同一份数据重复执行只会产生 0/0/0；删除的待办会同步从日历移除。
 */
export async function runCalendarSync(
  options: { force?: boolean } = {}
): Promise<CalendarSyncOutcome> {
  const state = await loadCalendarSyncState();
  if (!state.enabled && options.force !== true) {
    return { status: 'skipped', reason: 'disabled' };
  }
  if (!isCalendarSyncSupported()) {
    return { status: 'skipped', reason: 'unsupported' };
  }
  const granted = await requestCalendarPermission();
  if (!granted) {
    return { status: 'denied' };
  }
  try {
    const [plans, tempTasks] = await Promise.all([loadCustomPlanStates(), loadTempTasks()]);
    const events = buildCalendarEvents(plans, tempTasks, businessToday());
    const summary = await syncCalendarEvents(events);
    const at = new Date().toISOString();
    await saveCalendarSyncState({
      enabled: state.enabled,
      lastSyncAt: at,
      lastSummary: {
        created: summary.created,
        updated: summary.updated,
        deleted: summary.deleted,
        total: summary.total
      }
    });
    return {
      status: 'ok',
      created: summary.created,
      updated: summary.updated,
      deleted: summary.deleted,
      total: summary.total,
      at
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : '日历同步失败';
    await saveCalendarSyncState({ ...state, lastError: message });
    return { status: 'failed', message };
  }
}
