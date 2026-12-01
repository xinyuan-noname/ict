import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createDefaultUnits,
  normalizeCheckUnits,
  type CheckLogs,
  type CheckUnits
} from '../model/checkUnit';
import { migrateCustomPlansToUnits } from '../model/legacyCheckMigration';
import { loadCustomPlanStates } from './customPlanStore';

const UNITS_KEY = 'local.checkUnits.v1';
const LOGS_KEY = 'local.checkLogs.v1';

async function migrateLegacyPlans(): Promise<CheckUnits | null> {
  return migrateCustomPlansToUnits(await loadCustomPlanStates());
}

export async function loadCheckUnits(): Promise<CheckUnits> {
  try {
    const raw = await AsyncStorage.getItem(UNITS_KEY);
    if (raw) {
      return normalizeCheckUnits(JSON.parse(raw) as unknown);
    }
    const migrated = await migrateLegacyPlans();
    if (migrated) {
      await saveCheckUnits(migrated);
      return migrated;
    }
    return createDefaultUnits();
  } catch {
    return createDefaultUnits();
  }
}

export async function saveCheckUnits(units: CheckUnits): Promise<void> {
  await AsyncStorage.setItem(UNITS_KEY, JSON.stringify(units));
}

export async function loadCheckLogs(): Promise<CheckLogs> {
  try {
    const raw = await AsyncStorage.getItem(LOGS_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return {};
    }
    const logs: CheckLogs = {};
    for (const [checkId, days] of Object.entries(parsed as Record<string, unknown>)) {
      if (!days || typeof days !== 'object') {
        continue;
      }
      const valid: Record<string, number> = {};
      for (const [day, value] of Object.entries(days as Record<string, unknown>)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(day) && typeof value === 'number' && value > 0) {
          valid[day] = 1;
        }
      }
      if (Object.keys(valid).length > 0) {
        logs[checkId] = valid;
      }
    }
    return logs;
  } catch {
    return {};
  }
}

export async function saveCheckLogs(logs: CheckLogs): Promise<void> {
  await AsyncStorage.setItem(LOGS_KEY, JSON.stringify(logs));
}
