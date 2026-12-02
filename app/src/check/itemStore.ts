import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createDefaultItemsState,
  normalizeItemsState,
  type ItemsState
} from '../model/item';
import {
  migrateCheckUnitsToItems,
  migrateCustomPlansToItems
} from '../model/legacyItemsMigration';

const KEY = 'local.items.v1';
const LEGACY_UNITS_KEY = 'local.checkUnits.v1';
const LEGACY_LOGS_KEY = 'local.checkLogs.v1';
const LEGACY_PLANS_KEY = 'local.customPlans.v2';

async function readJson(key: string): Promise<unknown> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

async function migrate(): Promise<ItemsState | null> {
  const [units, logs] = await Promise.all([
    readJson(LEGACY_UNITS_KEY),
    readJson(LEGACY_LOGS_KEY)
  ]);
  const fromUnits = migrateCheckUnitsToItems(units, logs);
  if (fromUnits) {
    return fromUnits;
  }
  return migrateCustomPlansToItems(await readJson(LEGACY_PLANS_KEY));
}

export async function loadItemsState(): Promise<ItemsState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      return normalizeItemsState(JSON.parse(raw) as unknown);
    }
    const migrated = await migrate();
    if (migrated) {
      await saveItemsState(migrated);
      return migrated;
    }
    return createDefaultItemsState();
  } catch {
    return createDefaultItemsState();
  }
}

export async function saveItemsState(state: ItemsState): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
}
