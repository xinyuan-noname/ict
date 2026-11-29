import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'local.expense.v1';

export const DEFAULT_EXPENSE_BUDGET_CENTS = 2800;

export interface ExpenseRecord {
  id: string;
  day: string;
  amountCents: number;
  note: string;
  createdAt: string;
}

export interface ExpenseData {
  budgetCents: number;
  records: ExpenseRecord[];
}

const DEFAULT_DATA: ExpenseData = {
  budgetCents: DEFAULT_EXPENSE_BUDGET_CENTS,
  records: []
};

export async function loadExpenseData(): Promise<ExpenseData> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) {
      return DEFAULT_DATA;
    }
    const parsed = JSON.parse(raw) as Partial<ExpenseData>;
    return {
      budgetCents:
        typeof parsed.budgetCents === 'number' && parsed.budgetCents > 0
          ? parsed.budgetCents
          : DEFAULT_EXPENSE_BUDGET_CENTS,
      records: Array.isArray(parsed.records) ? parsed.records : []
    };
  } catch {
    return DEFAULT_DATA;
  }
}

export async function saveExpenseData(data: ExpenseData): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(data));
}

export function formatYuan(cents: number): string {
  return (Math.max(0, cents) / 100).toFixed(2);
}
