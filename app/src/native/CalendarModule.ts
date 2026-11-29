import { NativeModules, PermissionsAndroid, Platform, type Permission } from 'react-native';
import type { CalendarTaskEvent } from '../calendar/calendarTasks';

export interface CalendarSyncSummary {
  calendarId: number;
  created: number;
  updated: number;
  deleted: number;
  total: number;
}

interface CalendarNativeModule {
  isAvailable(): Promise<boolean>;
  sync(payload: string): Promise<CalendarSyncSummary>;
  clear(): Promise<{ deleted: number }>;
}

function nativeCalendar(): CalendarNativeModule | undefined {
  const mod = (NativeModules as Record<string, unknown>).CalendarModule;
  if (mod && typeof mod === 'object') {
    return mod as CalendarNativeModule;
  }
  return undefined;
}

/** Web / Windows 没有系统日历写入能力，调用方必须降级而不是报错。 */
export function isCalendarSyncSupported(): boolean {
  return Platform.OS === 'android' && nativeCalendar() !== undefined;
}

export async function requestCalendarPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  const permissions: Permission[] = [
    PermissionsAndroid.PERMISSIONS.READ_CALENDAR as Permission,
    PermissionsAndroid.PERMISSIONS.WRITE_CALENDAR as Permission
  ];
  const granted = await PermissionsAndroid.requestMultiple(permissions);
  return permissions.every((item) => granted[item] === PermissionsAndroid.RESULTS.GRANTED);
}

export async function syncCalendarEvents(
  events: readonly CalendarTaskEvent[]
): Promise<CalendarSyncSummary> {
  const mod = nativeCalendar();
  if (!mod) {
    throw new Error('calendar module unavailable');
  }
  return mod.sync(JSON.stringify({ events }));
}

export async function clearCalendarEvents(): Promise<number> {
  const mod = nativeCalendar();
  if (!mod) {
    throw new Error('calendar module unavailable');
  }
  const result = await mod.clear();
  return result?.deleted ?? 0;
}
