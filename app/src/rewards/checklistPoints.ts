import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'local.checklistPoints.v1';

export interface ChecklistPointEntry {
  id: string;
  amount: number;
  reason: string;
  at: string;
}

export interface ChecklistPointsState {
  balance: number;
  owned: string[];
  entries: ChecklistPointEntry[];
}

const EMPTY: ChecklistPointsState = { balance: 0, owned: [], entries: [] };

export async function loadChecklistPoints(): Promise<ChecklistPointsState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) {
      return { ...EMPTY };
    }
    const parsed = JSON.parse(raw) as Partial<ChecklistPointsState>;
    return {
      balance: Number.isFinite(parsed.balance) ? Number(parsed.balance) : 0,
      owned: Array.isArray(parsed.owned) ? parsed.owned.filter((item) => typeof item === 'string') : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : []
    };
  } catch {
    return { ...EMPTY };
  }
}

async function save(state: ChecklistPointsState): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
}

/** 同一个 id 只发一次，避免重复点完成刷积分。 */
export async function awardChecklistPoints(
  id: string,
  amount: number,
  reason: string
): Promise<ChecklistPointsState> {
  const state = await loadChecklistPoints();
  if (state.entries.some((entry) => entry.id === id) || amount <= 0) {
    return state;
  }
  const next: ChecklistPointsState = {
    ...state,
    balance: state.balance + amount,
    entries: [
      { id, amount, reason, at: new Date().toISOString() },
      ...state.entries
    ].slice(0, 80)
  };
  await save(next);
  return next;
}

export async function spendChecklistPoints(
  itemId: string,
  amount: number,
  reason: string
): Promise<ChecklistPointsState> {
  const state = await loadChecklistPoints();
  if (state.owned.includes(itemId) || state.balance < amount) {
    return state;
  }
  const next: ChecklistPointsState = {
    ...state,
    balance: state.balance - amount,
    owned: [...state.owned, itemId],
    entries: [
      { id: `spend:${itemId}:${Date.now()}`, amount: -amount, reason, at: new Date().toISOString() },
      ...state.entries
    ].slice(0, 80)
  };
  await save(next);
  return next;
}
