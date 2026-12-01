import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeStatistics, type Statistic } from '../model/statistic';

const KEY = 'local.statistics.v1';

export async function loadStatistics(): Promise<Statistic[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) {
      return [];
    }
    return normalizeStatistics(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

export async function saveStatistics(statistics: Statistic[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(statistics));
}
