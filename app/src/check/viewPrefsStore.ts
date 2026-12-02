import AsyncStorage from '@react-native-async-storage/async-storage';

export interface ViewPrefs {
  /** 清单页是否显示已结束清单 */
  showEndedSets: boolean;
  /** 日历是否显示「这天完成」 */
  calendarShowCompleted: boolean;
  /** 日历是否显示过期预警 */
  calendarShowOverdue: boolean;
}

export const DEFAULT_VIEW_PREFS: ViewPrefs = {
  showEndedSets: true,
  calendarShowCompleted: true,
  calendarShowOverdue: true
};

const KEY = 'local.viewPrefs.v1';

export async function loadViewPrefs(): Promise<ViewPrefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) {
      return { ...DEFAULT_VIEW_PREFS };
    }
    const parsed = JSON.parse(raw) as Partial<ViewPrefs> | null;
    return {
      showEndedSets:
        typeof parsed?.showEndedSets === 'boolean'
          ? parsed.showEndedSets
          : DEFAULT_VIEW_PREFS.showEndedSets,
      calendarShowCompleted:
        typeof parsed?.calendarShowCompleted === 'boolean'
          ? parsed.calendarShowCompleted
          : DEFAULT_VIEW_PREFS.calendarShowCompleted,
      calendarShowOverdue:
        typeof parsed?.calendarShowOverdue === 'boolean'
          ? parsed.calendarShowOverdue
          : DEFAULT_VIEW_PREFS.calendarShowOverdue
    };
  } catch {
    return { ...DEFAULT_VIEW_PREFS };
  }
}

export async function saveViewPrefs(prefs: ViewPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // 偏好保存失败不影响主流程
  }
}
