import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'local.checkCategories.v1';

export type EnabledCategories = Record<string, boolean>;

export async function loadEnabledCategories(): Promise<EnabledCategories> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as EnabledCategories;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveEnabledCategories(enabled: EnabledCategories): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(enabled));
}
