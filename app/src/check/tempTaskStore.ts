import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeTempTasks, type TempTask } from '../model/tempTask';

const KEY = 'local.tempTasks.v1';

export type { TempTask } from '../model/tempTask';

export function parseTempTasks(raw: string | null): TempTask[] {
  if (!raw) {
    return [];
  }
  try {
    return normalizeTempTasks(JSON.parse(raw));
  } catch {
    return [];
  }
}

export async function loadTempTasks(): Promise<TempTask[]> {
  try {
    return parseTempTasks(await AsyncStorage.getItem(KEY));
  } catch {
    return [];
  }
}

export async function saveTempTasks(tasks: TempTask[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(tasks));
}
