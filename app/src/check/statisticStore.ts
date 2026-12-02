import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  normalizeStatistics,
  type Statistic
} from '../model/statistic';

const KEY = 'local.statistics.v2';
const LEGACY_KEY = 'local.statistics.v1';

export async function loadStatistics(): Promise<Statistic[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      return normalizeStatistics(JSON.parse(raw) as unknown);
    }
    const legacy = await AsyncStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const migrated = normalizeStatistics(JSON.parse(legacy) as unknown);
      await saveStatistics(migrated);
      return migrated;
    }
    return normalizeStatistics([]);
  } catch {
    return normalizeStatistics([]);
  }
}

export async function saveStatistics(statistics: Statistic[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(statistics));
}
