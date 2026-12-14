import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import {
  STATISTIC_KIND_LABEL,
  STATISTIC_PERIODS,
  STAT_CHART_PERIODS,
  goalProgress,
  goalStatusText,
  goalsOf,
  normalizeTarget,
  periodGoalLabel,
  statChartRangeLabel,
  statisticChartBuckets,
  statisticDisplayValue,
  withGoal,
  withStatisticValue,
  withoutGoal,
  type StatChartPeriod,
  type StatGoal,
  type Statistic,
  type StatisticPeriod
} from '../../model/statistic';
import { showDialog } from '../../components/AppDialog';
import { FieldLabel } from '../items/itemUi';
import { StatChart } from './StatChart';
import {
  AppButton,
  IconBadge,
  PageScroll,
  ProgressBar,
  Segmented,
  Sheet,
  Surface,
  UIText
} from '../../ui/primitives';
import { palette, radius, useTheme } from '../../ui/theme';

export interface StatisticsPageProps {
  statistics: Statistic[];
  today: string;
  focus?: { statisticId: string; token: number };
  onFocusConsumed?: () => void;
  onChange: (next: Statistic[]) => void;
}

/** 统计：默认身高/体重/饮水/运动，可开关；在这里记录数值并设日/周/季目标。 */
export function StatisticsPage({
  statistics,
  today,
  focus,
  onFocusConsumed,
  onChange
}: StatisticsPageProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const deep = feature.custom.deep;

  const [recordId, setRecordId] = useState('');
  const [chartPeriod, setChartPeriod] = useState<StatChartPeriod>('day');
  const [selectedStatId, setSelectedStatId] = useState('');
  const [valueText, setValueText] = useState('');
  const [recordError, setRecordError] = useState('');
  const [goalStatId, setGoalStatId] = useState('');
  const [goalPeriod, setGoalPeriod] = useState<StatisticPeriod>('day');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalError, setGoalError] = useState('');

  const active = statistics.filter((statistic) => statistic.enabled);
  const selectedStat =
    active.find((statistic) => statistic.id === selectedStatId) ?? active[0] ?? null;
  const recordStat = statistics.find((statistic) => statistic.id === recordId) ?? null;
  const goalStat = statistics.find((statistic) => statistic.id === goalStatId) ?? null;

  useEffect(() => {
    if (selectedStat && selectedStat.id !== selectedStatId) {
      setSelectedStatId(selectedStat.id);
    }
  }, [selectedStat, selectedStatId]);

  useEffect(() => {
    if (!focus) {
      return;
    }
    const statistic = statistics.find((item) => item.id === focus.statisticId);
    if (statistic) {
      setSelectedStatId(statistic.id);
      setRecordId(statistic.id);
      const current = statistic.records[today] ?? 0;
      setValueText(current > 0 ? String(current) : '');
      setRecordError('');
      onFocusConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.token]);

  const openRecord = (statistic: Statistic): void => {
    setRecordId(statistic.id);
    const current = statistic.records[today] ?? 0;
    setValueText(current > 0 ? String(current) : '');
    setRecordError('');
  };

  const closeRecord = (): void => {
    setRecordId('');
    setValueText('');
    setRecordError('');
  };

  const saveRecord = (): void => {
    if (!recordStat) {
      return;
    }
    const trimmed = valueText.trim();
    const parsed = trimmed ? Number.parseFloat(trimmed.replace(',', '.')) : 0;
    if (!Number.isFinite(parsed) || parsed < 0) {
      setRecordError('请输入记录到的数值');
      return;
    }
    onChange(
      statistics.map((statistic) =>
        statistic.id === recordStat.id
          ? withStatisticValue(statistic, today, parsed)
          : statistic
      )
    );
    closeRecord();
  };

  const clearToday = (): void => {
    if (!recordStat) {
      return;
    }
    onChange(
      statistics.map((statistic) =>
        statistic.id === recordStat.id
          ? withStatisticValue(statistic, today, 0)
          : statistic
      )
    );
    closeRecord();
  };

  const openGoalSheet = (statistic: Statistic): void => {
    setGoalStatId(statistic.id);
    const available = STATISTIC_PERIODS.find(
      (period) => !statistic.goals.some((goal) => goal.period === period.key)
    );
    setGoalPeriod(available?.key ?? 'day');
    setGoalTarget('');
    setGoalError('');
  };

  const closeGoalSheet = (): void => {
    setGoalStatId('');
    setGoalError('');
    setGoalTarget('');
  };

  const addGoal = (): void => {
    if (!goalStat) {
      return;
    }
    const target = Number.parseFloat(goalTarget.replace(',', '.'));
    if (!Number.isFinite(target) || target <= 0) {
      setGoalError('目标需要大于 0');
      return;
    }
    onChange(
      statistics.map((statistic) =>
        statistic.id === goalStat.id
          ? withGoal(statistic, goalPeriod, normalizeTarget(target))
          : statistic
      )
    );
    closeGoalSheet();
  };

  const removeGoal = (statistic: Statistic, goal: StatGoal): void => {
    onChange(
      statistics.map((item) =>
        item.id === statistic.id ? withoutGoal(item, goal.id) : item
      )
    );
  };

  const deleteStatistic = (statistic: Statistic): void => {
    showDialog({
      title: '删除统计',
      message: `删除「${statistic.name}」后，它的数值与目标也会删除。`,
      confirmText: '删除',
      destructive: true,
      onConfirm: () => {
        onChange(statistics.filter((item) => item.id !== statistic.id));
        closeGoalSheet();
        closeRecord();
      }
    });
  };

  const availablePeriods = useMemo(() => {
    if (!goalStat) {
      return STATISTIC_PERIODS;
    }
    return STATISTIC_PERIODS.filter(
      (period) => !goalStat.goals.some((goal) => goal.period === period.key)
    );
  }, [goalStat]);

  const quickStep = (() => {
    if (!recordStat) {
      return 1;
    }
    const dayGoal = recordStat.goals.find((goal) => goal.period === 'day');
    if (dayGoal) {
      return Math.max(1, Math.round(dayGoal.target / 4));
    }
    return recordStat.unit === 'ml' ? 250 : 1;
  })();

  const recordQuickAdd = (delta: number): void => {
    const base = Number.parseFloat(valueText.replace(',', '.'));
    const start = Number.isFinite(base) ? base : 0;
    setValueText(String(Math.max(0, Math.round(start + delta))));
    setRecordError('');
  };

  const renderGoal = (statistic: Statistic, goal: StatGoal): React.JSX.Element => {
    const progress = goalProgress(statistic, goal, today);
    const color = progress.met ? palette.success : accent;
    return (
      <View key={goal.id} style={styles.goalRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.goalTitleRow}>
            <UIText variant="caption" color={color} style={{ fontWeight: '700' }}>
              {periodGoalLabel(goal.period)} {goal.target} {statistic.unit}
            </UIText>
            <UIText variant="caption" tone="faint" numberOfLines={1}>
              {progress.hasValue
                ? `${Math.round(progress.value)} / ${goal.target}`
                : '还没记录'}
            </UIText>
          </View>
          <View style={{ marginTop: 5 }}>
            <ProgressBar ratio={progress.ratio} color={color} height={4} />
          </View>
          <UIText
            variant="caption"
            color={progress.met ? palette.success : palette.muted}
            numberOfLines={1}
            style={{ marginTop: 3 }}
          >
            {goalStatusText(statistic, goal, today)}
          </UIText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`删除 ${statistic.name} 的${periodGoalLabel(goal.period)}目标`}
          onPress={() => removeGoal(statistic, goal)}
          hitSlop={8}
          style={({ pressed }) => [styles.goalDelete, pressed && { opacity: 0.55 }]}
        >
          <UIText variant="caption" tone="faint">
            ✕
          </UIText>
        </Pressable>
      </View>
    );
  };

  return (
    <PageScroll>
      {active.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statNav}
          style={{ marginTop: 2, marginBottom: 8 }}
        >
          {active.map((statistic) => {
            const activeTab = statistic.id === selectedStat?.id;
            return (
              <Pressable
                key={statistic.id}
                accessibilityRole="button"
                accessibilityState={{ selected: activeTab }}
                onPress={() => setSelectedStatId(statistic.id)}
                style={[
                  styles.statTab,
                  activeTab && { backgroundColor: accent, borderColor: accent }
                ]}
              >
                <UIText
                  variant="caption"
                  color={activeTab ? palette.white : palette.muted}
                  style={{ fontWeight: activeTab ? '700' : '500' }}
                >
                  {statistic.name}
                </UIText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <Segmented
        options={STAT_CHART_PERIODS}
        value={chartPeriod}
        onChange={setChartPeriod}
        accent={accent}
        compact
        style={{ marginTop: 4 }}
      />

      {active.length === 0 ? (
        <Surface tone="soft" style={styles.emptyCard}>
          <IconBadge icon="统" accent={accent} size={48} />
          <UIText variant="h2" style={{ marginTop: 12 }}>
            还没有启用的统计
          </UIText>
          <UIText variant="small" tone="muted" align="center" style={{ marginTop: 5 }}>
            在右上角设置里打开需要的统计。
          </UIText>
        </Surface>
      ) : (
        active.map((statistic) => {
          if (statistic.id !== selectedStat?.id) {
            return null;
          }
          const display = statisticDisplayValue(statistic, today);
          const goals = goalsOf(statistic);
          const chartTarget =
            chartPeriod === 'month'
              ? undefined
              : statistic.goals.find((goal) => goal.period === chartPeriod)?.target;
          return (
            <Surface key={statistic.id} style={styles.card}>
              <View style={styles.cardHead}>
                <IconBadge icon={statistic.name.trim().slice(0, 1)} accent={accent} size={38} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <UIText variant="bodyStrong" numberOfLines={1}>
                    {statistic.name}
                  </UIText>
                  <UIText variant="caption" tone="muted" numberOfLines={1} style={{ marginTop: 2 }}>
                    {STATISTIC_KIND_LABEL[statistic.kind]}型 ·{' '}
                    {statistic.aggregate === 'sum' ? '按累计' : '取最新'} · {statistic.unit}
                  </UIText>
                </View>
                <View style={styles.valueBox}>
                  <UIText variant="h2" color={deep}>
                    {display.hasValue ? Math.round(display.value) : '—'}
                  </UIText>
                  <UIText variant="caption" tone="muted">
                    {statistic.unit}
                  </UIText>
                </View>
              </View>
              <UIText variant="caption" tone="muted" style={{ marginTop: 6 }}>
                {display.hasValue
                  ? statistic.aggregate === 'latest'
                    ? `最新记录 ${display.day}`
                    : `今日 ${Math.round(display.value)} ${statistic.unit}`
                  : statistic.aggregate === 'latest'
                    ? '还没有任何记录'
                    : '今天还没记录'}
              </UIText>

              <StatChart
                buckets={statisticChartBuckets(statistic, chartPeriod, today)}
                kind={statistic.kind}
                unit={statistic.unit}
                accent={accent}
                {...(chartTarget !== undefined ? { target: chartTarget } : {})}
              />
              <UIText variant="caption" tone="faint" style={{ marginTop: 2 }}>
                {statChartRangeLabel(chartPeriod)} · 按
                {chartPeriod === 'day' ? '天' : chartPeriod === 'week' ? '周' : chartPeriod === 'month' ? '月' : '季'}
                汇总
              </UIText>

              <View style={styles.goalsBlock}>
                {goals.length === 0 ? (
                  <UIText variant="caption" tone="faint">
                    还没有目标，可以先设一个日 / 周 / 季目标。
                  </UIText>
                ) : (
                  goals.map((goal) => renderGoal(statistic, goal))
                )}
              </View>

              <View style={styles.cardActions}>
                <AppButton
                  label="记录"
                  size="sm"
                  accent={accent}
                  onPress={() => openRecord(statistic)}
                />
                <AppButton
                  label="＋ 目标"
                  size="sm"
                  variant="secondary"
                  accent={accent}
                  onPress={() => openGoalSheet(statistic)}
                />
              </View>
            </Surface>
          );
        })
      )}

      <Sheet
        visible={recordStat !== null}
        onClose={closeRecord}
        title={recordStat ? `记录 · ${recordStat.name}` : '记录'}
        footer={<AppButton label="保存今天的记录" accent={accent} fullWidth onPress={saveRecord} />}
      >
        {recordStat ? (
          <>
            <UIText variant="small" tone="muted" style={{ lineHeight: 19 }}>
              今天 {today.slice(5)} ·{' '}
              {recordStat.aggregate === 'sum' ? '按累计' : '取最新值'}
              {recordStat.goals.length > 0
                ? ` · 已设 ${recordStat.goals.length} 个目标`
                : ' · 还没有目标'}
            </UIText>
            <View style={styles.recordInputRow}>
              <TextInput
                value={valueText}
                onChangeText={(next) => {
                  setValueText(next);
                  setRecordError('');
                }}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={palette.faint}
                style={styles.recordInput}
              />
              <UIText variant="h2" tone="muted">
                {recordStat.unit}
              </UIText>
            </View>
            <View style={styles.quickRow}>
              {[quickStep, quickStep * 2, quickStep * 4].map((step, index) => (
                <Pressable
                  key={`${step}_${index}`}
                  accessibilityRole="button"
                  onPress={() => recordQuickAdd(step)}
                  style={({ pressed }) => [styles.quickChip, pressed && { opacity: 0.65 }]}
                >
                  <UIText variant="caption" color={accent} style={{ fontWeight: '700' }}>
                    ＋{step}
                  </UIText>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                onPress={clearToday}
                style={({ pressed }) => [styles.quickChip, pressed && { opacity: 0.65 }]}
              >
                <UIText variant="caption" color={palette.muted} style={{ fontWeight: '700' }}>
                  清空今天
                </UIText>
              </Pressable>
            </View>
            {recordError ? (
              <UIText variant="caption" color={palette.danger} style={{ marginTop: 8 }}>
                {recordError}
              </UIText>
            ) : null}
          </>
        ) : null}
      </Sheet>

      <Sheet
        visible={goalStat !== null}
        onClose={closeGoalSheet}
        title={goalStat ? `目标 · ${goalStat.name}` : '目标'}
        footer={
          availablePeriods.length > 0 ? (
            <AppButton label="保存目标" accent={accent} fullWidth onPress={addGoal} />
          ) : undefined
        }
      >
        {goalStat ? (
          <>
            <UIText variant="caption" tone="muted" style={{ lineHeight: 18 }}>
              目标会出现在条目页作为提醒；达标判断仍按统计页记录计算。
            </UIText>
            <View style={{ marginTop: 14 }}>
              {goalsOf(goalStat).length === 0 ? (
                <UIText variant="small" tone="muted">
                  还没有目标。
                </UIText>
              ) : (
                goalsOf(goalStat).map((goal) => (
                  <View key={goal.id} style={styles.goalManageRow}>
                    <UIText variant="bodyStrong">
                      {periodGoalLabel(goal.period)} · {goal.target} {goalStat.unit}
                    </UIText>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <UIText variant="caption" tone="muted">
                        {goalStatusText(goalStat, goal, today)}
                      </UIText>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => removeGoal(goalStat, goal)}
                        hitSlop={8}
                      >
                        <UIText variant="caption" color={palette.danger} style={{ fontWeight: '700' }}>
                          删除
                        </UIText>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}
            </View>

            {availablePeriods.length > 0 ? (
              <View style={{ marginTop: 16 }}>
                <FieldLabel label="新增目标" hint="每个周期一个" />
                <Segmented
                  options={availablePeriods.map((period) => ({
                    key: period.key,
                    label: period.goalLabel
                  }))}
                  value={goalPeriod}
                  onChange={(next) => {
                    setGoalPeriod(next);
                    setGoalError('');
                  }}
                  accent={accent}
                  compact
                />
                <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TextInput
                    value={goalTarget}
                    onChangeText={(next) => {
                      setGoalTarget(next);
                      setGoalError('');
                    }}
                    keyboardType="decimal-pad"
                    placeholder="目标值"
                    placeholderTextColor={palette.faint}
                    style={[styles.input, { flex: 1 }]}
                  />
                  <UIText variant="bodyStrong" tone="muted">
                    {goalStat.unit}
                  </UIText>
                </View>
                <UIText variant="caption" tone="faint" style={{ marginTop: 6 }}>
                  {goalStat.kind === 'limit'
                    ? '限额型：这个周期内的数值不超过目标。'
                    : '达到型：这个周期内的数值达到目标。'}
                </UIText>
                {goalError ? (
                  <UIText variant="caption" color={palette.danger} style={{ marginTop: 6 }}>
                    {goalError}
                  </UIText>
                ) : null}
              </View>
            ) : (
              <UIText variant="caption" tone="faint" style={{ marginTop: 16 }}>
                日 / 周 / 季三个目标都已设置；删除一个后可以重新添加。
              </UIText>
            )}

            {!goalStat.builtin ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => deleteStatistic(goalStat)}
                style={({ pressed }) => [styles.deleteStatRow, pressed && { opacity: 0.6 }]}
              >
                <UIText variant="caption" color={palette.danger} style={{ fontWeight: '700' }}>
                  删除这个统计
                </UIText>
              </Pressable>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 10, marginBottom: 10 },
  statNav: { gap: 6, paddingRight: 4 },
  statTab: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minHeight: 36,
    justifyContent: 'center'
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  valueBox: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  goalsBlock: { marginTop: 12, gap: 10 },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: palette.line
  },
  goalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  goalDelete: { paddingHorizontal: 2, paddingVertical: 2 },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 12
  },
  emptyCard: { alignItems: 'center', paddingVertical: 26, marginTop: 10 },
  recordInputRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginTop: 14,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
    paddingBottom: 6
  },
  recordInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '800',
    color: palette.ink,
    paddingVertical: 2
  },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  quickChip: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: palette.surfaceAlt
  },
  input: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink
  },
  goalManageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  deleteStatRow: { alignSelf: 'center', marginTop: 18, paddingVertical: 6 }
});
