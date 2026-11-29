import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'local.tempTasks.v1';

export interface TempTask {
  id: string;
  day: string;
  title: string;
  done: boolean;
  createdAt: string;
}

export async function loadTempTasks(): Promise<TempTask[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as TempTask[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveTempTasks(tasks: TempTask[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(tasks));
}
