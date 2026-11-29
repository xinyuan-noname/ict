import AsyncStorage from '@react-native-async-storage/async-storage';

/** 华为日历同步的本地状态：开关、上次同步结果与错误。 */
const KEY = 'local.calendarSync.v1';

export interface CalendarSyncSummaryView {
  created: number;
  updated: number;
  deleted: number;
  total: number;
}

export interface CalendarSyncState {
  enabled: boolean;
  lastSyncAt?: string;
  lastSummary?: CalendarSyncSummaryView;
  lastError?: string;
}

const DEFAULT_STATE: CalendarSyncState = { enabled: false };

function readSummary(raw: unknown): CalendarSyncSummaryView | undefined {
  if (!raw || typeof raw !== 'object') {
    return undefined;
  }
  const record = raw as Record<string, unknown>;
  const pick = (key: string): number =>
    typeof record[key] === 'number' && Number.isFinite(record[key]) ? (record[key] as number) : 0;
  return { created: pick('created'), updated: pick('updated'), deleted: pick('deleted'), total: pick('total') };
}

export async function loadCalendarSyncState(): Promise<CalendarSyncState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) {
      return { ...DEFAULT_STATE };
    }
    const parsed = JSON.parse(raw) as Partial<CalendarSyncState>;
    return {
      enabled: parsed.enabled === true,
      lastSyncAt: typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt : undefined,
      lastSummary: readSummary(parsed.lastSummary),
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : undefined
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export async function saveCalendarSyncState(state: CalendarSyncState): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
}
