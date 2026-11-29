import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { businessToday } from '../../model/waterGoal';
import { formatMonthDay } from '../../shared/format';
import {
  DEFAULT_EXPENSE_BUDGET_CENTS,
  formatYuan,
  loadExpenseData,
  saveExpenseData,
  type ExpenseData,
  type ExpenseRecord
} from '../../check/expenseStore';
import {
  AppButton,
  IconBadge,
  PageScroll,
  Pill,
  ProgressBar,
  SectionHeader,
  StatTile,
  Surface,
  UIText
} from '../../ui/primitives';
import { palette, radius, useTheme } from '../../ui/theme';

function formatQuickAmount(cents: number): string {
  const yuan = cents / 100;
  return Number.isInteger(yuan) ? String(yuan) : yuan.toFixed(2);
}

function recentAmounts(records: ExpenseRecord[]): number[] {
  const seen = new Set<number>();
  const result: number[] = [];
  for (const record of records) {
    if (record.amountCents <= 0 || seen.has(record.amountCents)) {
      continue;
    }
    seen.add(record.amountCents);
    result.push(record.amountCents);
    if (result.length === 5) {
      break;
    }
  }
  return result;
}

function startOfWeek(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - weekday + 1);
  return date.toISOString().slice(0, 10);
}

function startOfQuarter(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCMonth(Math.floor(date.getUTCMonth() / 3) * 3, 1);
  return date.toISOString().slice(0, 10);
}

function amountFromInput(value: string): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    return 0;
  }
  return Math.round(number * 100);
}

export function ExpensePanel({ tab }: { tab: 'today' | 'stats' }): React.JSX.Element {
  const { feature } = useTheme();
  const expense = feature.expense;
  const [data, setData] = useState<ExpenseData>({
    budgetCents: DEFAULT_EXPENSE_BUDGET_CENTS,
    records: []
  });
  const [amount, setAmount] = useState('28');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [budgetEditing, setBudgetEditing] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('28.00');
  const [budgetError, setBudgetError] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void loadExpenseData().then((next) => {
      setData(next);
      setBudgetDraft(formatYuan(next.budgetCents));
      const latest = next.records[0];
      if (latest) {
        setAmount(formatQuickAmount(latest.amountCents));
      }
      setLoaded(true);
    });
  }, []);

  const today = businessToday();
  const todayRecords = data.records.filter((record) => record.day === today);
  const todaySpent = todayRecords.reduce((sum, record) => sum + record.amountCents, 0);
  const remaining = data.budgetCents - todaySpent;
  const ratio = Math.min(1, todaySpent / Math.max(1, data.budgetCents));
  const recent = recentAmounts(data.records);
  const quickChips = recent.length > 0 ? recent : [DEFAULT_EXPENSE_BUDGET_CENTS];

  const persist = (next: ExpenseData): void => {
    setData(next);
    void saveExpenseData(next);
  };

  const addRecord = (): void => {
    const cents = amountFromInput(amount);
    if (cents <= 0 || cents > 10000000) {
      setError('请输入 0.01–100000 元之间的金额');
      return;
    }
    setError('');
    const record: ExpenseRecord = {
      id: `ex_${Date.now()}`,
      day: today,
      amountCents: cents,
      note: note.trim(),
      createdAt: new Date().toISOString()
    };
    persist({ ...data, records: [record, ...data.records] });
    setNote('');
  };

  const removeRecord = (id: string): void => {
    persist({ ...data, records: data.records.filter((record) => record.id !== id) });
  };

  const saveBudget = (): void => {
    const cents = amountFromInput(budgetDraft);
    if (cents <= 0 || cents > 10000000) {
      setBudgetError('请输入 0.01–100000 元之间的上限');
      return;
    }
    setBudgetError('');
    persist({ ...data, budgetCents: cents });
    setBudgetEditing(false);
  };

  if (!loaded) {
    return <PageScroll><View /></PageScroll>;
  }

  if (tab === 'stats') {
    const total = data.records.reduce((sum, record) => sum + record.amountCents, 0);
    const days = new Set(data.records.map((record) => record.day)).size;
    const weekStart = startOfWeek(today);
    const monthStart = `${today.slice(0, 7)}-01`;
    const quarterStart = startOfQuarter(today);
    const periodTotal = (start: string): number =>
      data.records
        .filter((record) => record.day >= start && record.day <= today)
        .reduce((sum, record) => sum + record.amountCents, 0);
    return (
      <PageScroll>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <StatTile value={`¥${formatYuan(total)}`} unit="" label="累计花销" accent={expense.deep} icon="💰" />
          <StatTile value={data.records.length} unit="笔" label="累计记录" accent={expense.deep} icon="🧾" />
          <StatTile value={days} unit="天" label="记账天数" accent={expense.deep} icon="📅" />
        </View>

        <SectionHeader title="周期花销" caption="按周 / 月 / 季统计" style={{ marginTop: 22 }} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <StatTile value={`¥${formatYuan(periodTotal(weekStart))}`} unit="" label="本周" accent={expense.deep} />
          <StatTile value={`¥${formatYuan(periodTotal(monthStart))}`} unit="" label="本月" accent={expense.deep} />
          <StatTile value={`¥${formatYuan(periodTotal(quarterStart))}`} unit="" label="本季" accent={expense.deep} />
        </View>

        <SectionHeader title="每日预算" caption="花销上限可调整" style={{ marginTop: 22 }} />
        <Surface tone="soft">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <UIText variant="bodyStrong">今日剩余</UIText>
            <UIText variant="h2" color={remaining < 0 ? palette.danger : expense.deep}>
              ¥{formatYuan(Math.abs(remaining))}
            </UIText>
          </View>
          <ProgressBar ratio={ratio} color={remaining < 0 ? palette.danger : expense.main} height={8} />
          <UIText variant="caption" tone="muted" style={{ marginTop: 8 }}>
            {remaining < 0
              ? `已超出预算 ¥${formatYuan(-remaining)}`
              : `预算 ¥${formatYuan(data.budgetCents)}，今天还可花 ¥${formatYuan(remaining)}`}
          </UIText>
        </Surface>

        <SectionHeader title="最近记录" caption={`${data.records.length} 笔`} style={{ marginTop: 22 }} />
        {data.records.length === 0 ? (
          <Surface tone="soft">
            <UIText variant="small" tone="muted">还没有花销记录。</UIText>
          </Surface>
        ) : (
          <Surface padding={14}>
            {data.records.slice(0, 12).map((record, index) => (
              <RecordRow
                key={record.id}
                record={record}
                last={index === Math.min(12, data.records.length) - 1}
                onDelete={() => removeRecord(record.id)}
                accent={expense.main}
              />
            ))}
          </Surface>
        )}
      </PageScroll>
    );
  }

  return (
    <PageScroll>
      <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
        <View style={{ backgroundColor: expense.wash, padding: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pill label="今日花销" accent={expense.main} dot />
            <IconBadge icon="💰" accent={expense.main} size={38} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 8 }}>
            <UIText variant="display" color={expense.deep} style={{ fontSize: 42 }}>
              ¥{formatYuan(todaySpent)}
            </UIText>
            <UIText variant="small" tone="muted">/ ¥{formatYuan(data.budgetCents)}</UIText>
          </View>
          <UIText variant="small" tone="muted" style={{ marginTop: 2 }}>
            {remaining < 0
              ? `已超出今日预算 ¥${formatYuan(-remaining)}`
              : `今天还可花 ¥${formatYuan(remaining)}`}
          </UIText>
          <View style={{ marginTop: 14 }}>
            <ProgressBar ratio={ratio} color={remaining < 0 ? palette.danger : expense.main} height={9} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
            <StatTile value={todayRecords.length} unit="笔" label="今日记录" accent={expense.deep} />
            <StatTile value={`¥${formatYuan(data.budgetCents)}`} unit="" label="每日预算" accent={expense.deep} />
          </View>
        </View>
      </Surface>

      <Surface tone="soft" style={{ marginTop: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <UIText variant="caption" tone="muted">花销上限</UIText>
            <UIText variant="h2" color={expense.deep} style={{ marginTop: 2 }}>
              ¥{formatYuan(data.budgetCents)}
            </UIText>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setBudgetDraft(formatYuan(data.budgetCents));
              setBudgetError('');
              setBudgetEditing((value) => !value);
            }}
          >
            <UIText variant="caption" color={expense.deep} style={{ fontWeight: '700' }}>
              {budgetEditing ? '取消' : '调整上限'}
            </UIText>
          </Pressable>
        </View>
        {budgetEditing ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <TextInput
              value={budgetDraft}
              onChangeText={setBudgetDraft}
              keyboardType="decimal-pad"
              placeholder="28.00"
              placeholderTextColor={palette.faint}
              style={[styles.input, { flex: 1 }]}
            />
            <AppButton label="保存" size="sm" accent={expense.main} onPress={saveBudget} />
          </View>
        ) : null}
        {budgetError ? (
          <UIText variant="caption" color={palette.danger} style={{ marginTop: 6 }}>{budgetError}</UIText>
        ) : null}
      </Surface>

      <SectionHeader
        title="记一笔"
        caption={recent.length > 0 ? '快速选择最近 5 次金额，也可手动输入' : '输入金额，首次默认 28 元'}
        style={{ marginTop: 22 }}
      />
      <Surface>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <UIText variant="caption" tone="muted" style={styles.label}>金额 元</UIText>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="28"
              placeholderTextColor={palette.faint}
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1 }}>
            <UIText variant="caption" tone="muted" style={styles.label}>备注</UIText>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="午饭 / 打车 / 日用"
              placeholderTextColor={palette.faint}
              style={styles.input}
            />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 7, marginTop: 10 }}>
          {quickChips.map((cents) => {
            const value = formatQuickAmount(cents);
            const active = amount === value;
            return (
              <Pressable
                key={cents}
                accessibilityRole="button"
                onPress={() => setAmount(value)}
                style={[styles.quick, active && { borderColor: expense.main, backgroundColor: expense.tint }]}
              >
                <UIText variant="caption" color={active ? expense.deep : palette.muted}>
                  ¥{value}
                </UIText>
              </Pressable>
            );
          })}
        </View>
        {error ? (
          <UIText variant="caption" color={palette.danger} style={{ marginTop: 8 }}>{error}</UIText>
        ) : null}
        <AppButton
          label="记录花销"
          fullWidth
          accent={expense.main}
          onPress={addRecord}
          style={{ marginTop: 12 }}
        />
      </Surface>

      <SectionHeader title="今日记录" caption={`${formatMonthDay(today)} · ${todayRecords.length} 笔`} style={{ marginTop: 22 }} />
      {todayRecords.length === 0 ? (
        <Surface tone="soft">
          <UIText variant="small" tone="muted">今天还没有花销记录。</UIText>
        </Surface>
      ) : (
        <Surface padding={14}>
          {todayRecords.map((record, index) => (
            <RecordRow
              key={record.id}
              record={record}
              last={index === todayRecords.length - 1}
              onDelete={() => removeRecord(record.id)}
              accent={expense.main}
            />
          ))}
        </Surface>
      )}
    </PageScroll>
  );
}

function RecordRow({
  record,
  last,
  onDelete,
  accent
}: {
  record: ExpenseRecord;
  last: boolean;
  onDelete: () => void;
  accent: string;
}): React.JSX.Element {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <IconBadge icon="🧾" accent={accent} size={30} />
      <View style={{ flex: 1 }}>
        <UIText variant="bodyStrong">¥{formatYuan(record.amountCents)}</UIText>
        <UIText variant="caption" tone="muted" numberOfLines={1} style={{ marginTop: 2 }}>
          {record.note || '未备注'} · {record.day}
        </UIText>
      </View>
      <Pressable accessibilityRole="button" onPress={onDelete} hitSlop={8}>
        <UIText variant="caption" tone="muted">删除</UIText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 5, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
    color: palette.ink
  },
  quick: {
    flex: 1,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingVertical: 7,
    alignItems: 'center',
    backgroundColor: palette.surfaceAlt
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line }
});
