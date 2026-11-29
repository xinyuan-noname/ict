import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  customSeriesNeeds,
  customPlanMetricLabel,
  type CustomPlanState,
  type CustomSeries
} from '../model/customPlan';
import { businessToday } from '../model/waterGoal';
import type { CheckSnapshot } from '../check/checkStore';
import type { EnglishSkill } from '../model/englishChecklist';
import type { ListKey } from '../navigation/shellState';
import {
  loadEnglish,
  loadMedication,
  loadSport,
  medViews
} from '../check/localData';
import { loadExpenseData, formatYuan } from '../check/expenseStore';
import { CHECKLIST_METRICS } from '../check/checklistRegistry';
import { ENGLISH_SKILLS } from '../model/englishChecklist';
import {
  AppButton,
  IconBadge,
  PageScroll,
  Pill,
  ProgressBar,
  SectionHeader,
  Surface,
  UIText
} from '../ui/primitives';
import { palette, radius, space, useTheme } from '../ui/theme';

interface DailyRow {
  state: CustomPlanState;
  skillName: string;
  series: CustomSeries;
  keys: string[];
  done: boolean;
  doneStages: number;
}

const ENGLISH_PERIOD_LABELS: Record<string, string> = {
  day: '今日',
  week: '本周',
  month: '本月'
};

function addDays(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function countEnglishPeriod(
  daily: Record<string, number>,
  period: string,
  today: string
): number {
  let cursor =
    period === 'week' ? startOfWeek(today) : period === 'month' ? `${today.slice(0, 7)}-01` : today;
  let total = 0;
  while (cursor <= today) {
    total += daily[cursor] ?? 0;
    cursor = addDays(cursor, 1);
  }
  return total;
}

function startOfWeek(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - weekday + 1);
  return date.toISOString().slice(0, 10);
}

function startOfQuarter(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const month = date.getUTCMonth();
  date.setUTCMonth(Math.floor(month / 3) * 3, 1);
  return date.toISOString().slice(0, 10);
}

export function DailyPage({
  plans,
  water,
  enabledLists,
  enabledEnglishSkills,
  onChangePlan,
  onOpenList,
  onOpenRepeat,
  onOpenDeadline,
  onOpenSettings
}: {
  plans: CustomPlanState[];
  water: CheckSnapshot;
  enabledLists: ListKey[];
  enabledEnglishSkills: EnglishSkill[];
  onChangePlan: (state: CustomPlanState) => void;
  onOpenList: (key: ListKey) => void;
  onOpenRepeat: () => void;
  onOpenDeadline: () => void;
  onOpenSettings: () => void;
}): React.JSX.Element {
  const { feature } = useTheme();
  const today = businessToday();
  const englishSkillsKey = enabledEnglishSkills.join(',');
  const [localStatus, setLocalStatus] = useState<
    Record<'medication' | 'sport' | 'expense', { done: boolean; primary: string; secondary: string }>
  >({
    medication: { done: false, primary: '加载中', secondary: '今日' },
    sport: { done: false, primary: '加载中', secondary: '周 / 月 / 季' },
    expense: { done: false, primary: '加载中', secondary: '今日' }
  });
  const [englishRows, setEnglishRows] = useState<
    { key: EnglishSkill; label: string; icon: string; count: number; target: number; periodLabel: string; done: boolean }[]
  >([]);

  useEffect(() => {
    void Promise.all([
      loadMedication().catch(() => ({ items: [], doses: [] })),
      loadSport().catch(() => []),
      loadExpenseData().catch(() => ({ budgetCents: 0, records: [] })),
      loadEnglish().catch(() => null)
    ]).then(([med, sport, expense, english]) => {
      const views = medViews(med.items, med.doses, today, new Date().getHours());
      const taken = views.filter((view) => view.status === 'taken' || view.status === 'late').length;
      const medDone = views.length > 0 && taken === views.length;
      const sportToday = sport.filter((item) => item.day === today);
      const weekStart = startOfWeek(today);
      const monthStart = `${today.slice(0, 7)}-01`;
      const quarterStart = startOfQuarter(today);
      const sportWeek = sport.filter((item) => item.day >= weekStart && item.day <= today).length;
      const sportMonth = sport.filter((item) => item.day >= monthStart && item.day <= today).length;
      const sportQuarter = sport.filter((item) => item.day >= quarterStart && item.day <= today).length;
      const expenseToday = expense.records.filter((item) => item.day === today);
      const expenseSpent = expenseToday.reduce((sum, item) => sum + item.amountCents, 0);
      const expenseRemaining = expense.budgetCents - expenseSpent;
      setLocalStatus({
        medication: {
          done: medDone,
          primary: views.length > 0 ? `${taken}/${views.length} 次` : '未设置计划',
          secondary: `今日 · ${CHECKLIST_METRICS.completion.label}`
        },
        sport: {
          done: sportToday.length > 0,
          primary: `周 ${sportWeek} · 月 ${sportMonth} · 季 ${sportQuarter}`,
          secondary: `今日 ${sportToday.length} 条 · ${CHECKLIST_METRICS.record.label}`
        },
        expense: {
          done: expenseToday.length > 0 && expenseRemaining >= 0,
          primary:
            expenseRemaining >= 0
              ? `今日还能花 ¥${formatYuan(expenseRemaining)}`
              : `今日已超支 ¥${formatYuan(-expenseRemaining)}`,
          secondary: `上限 ¥${formatYuan(expense.budgetCents)} · ${CHECKLIST_METRICS.limit.label}`
        }
      });

      if (english) {
        setEnglishRows(
          enabledEnglishSkills.map((skill) => {
            const meta = ENGLISH_SKILLS.find((item) => item.key === skill);
            const period =
              skill === 'reading'
                ? english.targetPeriod ?? 'day'
                : english.periodsBySkill?.[skill] ?? 'day';
            const target =
              skill === 'reading'
                ? english.target
                : english.targetsBySkill?.[skill] ?? 0;
            const daily = skill === 'reading' ? english.wordsByDay : english.dailyBySkill?.[skill] ?? {};
            const count = countEnglishPeriod(daily, period, today);
            return {
              key: skill,
              label: meta?.label ?? skill,
              icon: meta?.icon ?? '📖',
              count,
              target,
              periodLabel: ENGLISH_PERIOD_LABELS[period] ?? '今日',
              done: target > 0 && count >= target
            };
          })
        );
      } else {
        setEnglishRows([]);
      }
    });
  }, [today, englishSkillsKey]);

  const baseRows: {
    key: string;
    listKey: ListKey;
    name: string;
    icon: string;
    color: string;
    done: boolean;
    primary: string;
    secondary: string;
  }[] = [];
  if (enabledLists.includes('water')) {
    baseRows.push({
      key: 'water',
      listKey: 'water',
      name: '喝水',
      icon: '💧',
      color: feature.water.main,
      done: water.achieved,
      primary: `${water.totalMl}/${water.targetMl || 0} ml`,
      secondary: `今日 · ${CHECKLIST_METRICS.exceed.label}`
    });
  }
  for (const key of ['medication', 'sport', 'expense'] as const) {
    if (!enabledLists.includes(key)) {
      continue;
    }
    const status = localStatus[key];
    baseRows.push({
      key,
      listKey: key,
      name: key === 'medication' ? '服药' : key === 'sport' ? '运动' : '花销',
      icon: key === 'medication' ? '💊' : key === 'sport' ? '🏃' : '💰',
      color: feature[key].main,
      done: status.done,
      primary: status.primary,
      secondary: status.secondary
    });
  }
  if (enabledEnglishSkills.length > 0 && enabledLists.includes('english')) {
    for (const row of englishRows) {
      baseRows.push({
        key: `english:${row.key}`,
        listKey: 'english',
        name: `英语 · ${row.label}`,
        icon: row.icon,
        color: feature.english.main,
        done: row.done,
        primary: row.target > 0 ? `${row.count}/${row.target} 词` : '待设置目标',
        secondary: `${row.periodLabel} · ${CHECKLIST_METRICS.exceed.label}`
      });
    }
  }

  const rows = plans.flatMap((state) =>
    state.plan.skills.flatMap((skill) =>
      skill.series.map((series) => {
        const needs = customSeriesNeeds(series);
        const keys = needs.map((_, index) => `${series.id}_${index + 1}`);
        const doneStages = keys.filter((key) => {
          const target = state.itemTargets[key] ?? 1;
          return (state.itemProgress[key] ?? 0) >= target;
        }).length;
        return {
          state,
          skillName: skill.name,
          series,
          keys,
          done: keys.length > 0 && doneStages === keys.length,
          doneStages
        };
      })
    )
  );
  const deadlineRows = rows.filter(
    (row) => row.state.plan.mode === 'deadline' && !row.state.plan.archivedAt
  );
  const recurringRows = rows.filter((row) => (row.state.plan.mode ?? 'recurring') === 'recurring');
  const doneCount = rows.filter((row) => row.done).length + baseRows.filter((row) => row.done).length;
  const totalCount = rows.length + baseRows.length;
  const ratio = totalCount > 0 ? doneCount / totalCount : 0;

  const toggleRow = (row: DailyRow): void => {
    const nextProgress = { ...row.state.itemProgress };
    for (const key of row.keys) {
      nextProgress[key] = row.done ? 0 : row.state.itemTargets[key] ?? 1;
    }
    onChangePlan({ ...row.state, itemProgress: nextProgress });
  };

  if (totalCount === 0) {
    return (
      <PageScroll>
        <Surface tone="soft" style={{ alignItems: 'center', paddingVertical: 30 }}>
          <IconBadge icon="☀" accent={feature.custom.main} size={52} />
          <UIText variant="h2" style={{ marginTop: 14 }}>今天还没有每日事项</UIText>
          <UIText variant="body" tone="muted" style={{ marginTop: 6, textAlign: 'center' }}>
            已创建的截止清单和 AI 生成清单会汇总到这里。没有条目时，先创建一份清单。
          </UIText>
          <AppButton
            label="打开清单管理"
            onPress={onOpenSettings}
            fullWidth
            style={{ marginTop: 18 }}
          />
          <View style={{ flexDirection: 'row', gap: 9, marginTop: 8 }}>
            <AppButton label="重复清单" variant="ghost" onPress={onOpenRepeat} />
            <AppButton label="截止清单" variant="ghost" onPress={onOpenDeadline} />
          </View>
        </Surface>
      </PageScroll>
    );
  }

  return (
    <PageScroll>
      <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View>
              <Pill label="每日汇总" accent={feature.custom.main} dot />
              <UIText variant="h1" style={{ marginTop: 8 }}>今日待办</UIText>
            </View>
            <View style={styles.countCircle}>
              <UIText variant="h2" color={feature.custom.deep}>{doneCount}</UIText>
              <UIText variant="caption" tone="muted">/ {totalCount}</UIText>
            </View>
          </View>
          <UIText variant="small" tone="muted" style={{ marginTop: 2 }}>
            {doneCount === totalCount
              ? '今天的汇总事项已经全部完成'
              : `还有 ${totalCount - doneCount} 项待完成`}
          </UIText>
          <View style={{ marginTop: 12 }}>
            <ProgressBar ratio={ratio} color={feature.custom.main} height={8} />
          </View>
        </View>
      </Surface>

      {baseRows.length > 0 ? (
        <>
          <SectionHeader
            title="今日基础清单"
            caption={`${baseRows.filter((row) => row.done).length}/${baseRows.length} 项完成 · 点击进入清单`}
            style={{ marginTop: 22 }}
          />
          <Surface padding={0} style={{ overflow: 'hidden' }}>
            {baseRows.map((row, index) => (
              <DailyItemRow
                key={row.key}
                icon={row.icon}
                accent={row.color}
                title={row.name}
                primary={row.primary}
                secondary={row.secondary}
                done={row.done}
                role="button"
                last={index === baseRows.length - 1}
                onPress={() => onOpenList(row.listKey)}
              />
            ))}
          </Surface>
        </>
      ) : null}

      {deadlineRows.length > 0 ? (
        <>
          <SectionHeader
            title="截止清单"
            caption={`${deadlineRows.filter((row) => row.done).length}/${deadlineRows.length} 项完成`}
            style={{ marginTop: 22 }}
          />
          <Surface padding={0} style={{ overflow: 'hidden' }}>
            {deadlineRows.map((row, index) => (
              <DailyItemRow
                key={`${row.state.plan.id}_${row.series.id}`}
                icon={row.series.icon || '✓'}
                accent={feature.custom.main}
                title={row.series.name}
                primary={`${row.state.plan.title} · ${row.skillName}`}
                secondary={`${rowStageText(row)} · ${customPlanMetricLabel(row.state.plan.metric)}`}
                done={row.done}
                role="checkbox"
                last={index === deadlineRows.length - 1}
                onPress={() => toggleRow(row)}
              />
            ))}
          </Surface>
        </>
      ) : null}

      {recurringRows.length > 0 ? (
        <>
          <SectionHeader
            title="生成清单"
            caption={`${recurringRows.filter((row) => row.done).length}/${recurringRows.length} 项完成`}
            style={{ marginTop: 22 }}
          />
          <Surface padding={0} style={{ overflow: 'hidden' }}>
            {recurringRows.map((row, index) => (
              <DailyItemRow
                key={`${row.state.plan.id}_${row.series.id}`}
                icon={row.series.icon || '✓'}
                accent={feature.custom.main}
                title={row.series.name}
                primary={`${row.state.plan.title} · ${row.skillName}`}
                secondary={`${rowStageText(row)} · ${customPlanMetricLabel(row.state.plan.metric)}`}
                done={row.done}
                role="checkbox"
                last={index === recurringRows.length - 1}
                onPress={() => toggleRow(row)}
              />
            ))}
          </Surface>
        </>
      ) : null}

      <UIText variant="caption" tone="faint" align="center" style={{ marginTop: 18, lineHeight: 17 }}>
        每日汇总今日基础清单，以及已创建的截止清单和生成清单；勾选会在对应清单内同步进度。
      </UIText>
    </PageScroll>
  );
}

function rowStageText(row: DailyRow): string {
  return row.keys.length > 1 ? `${row.doneStages}/${row.keys.length} 阶段` : row.done ? '已完成' : '待完成';
}

function DailyItemRow({
  icon,
  accent,
  title,
  primary,
  secondary,
  done,
  role,
  last,
  onPress
}: {
  icon: string;
  accent: string;
  title: string;
  primary: string;
  secondary: string;
  done: boolean;
  role: 'button' | 'checkbox';
  last: boolean;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'checkbox' ? { checked: done } : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && { opacity: 0.72 }]}
    >
      <IconBadge icon={icon} accent={accent} size={32} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <UIText
          variant="bodyStrong"
          numberOfLines={1}
          style={{ textDecorationLine: done ? 'line-through' : 'none' }}
        >
          {title}
        </UIText>
        <UIText variant="caption" color={accent} numberOfLines={1} style={{ marginTop: 2, fontWeight: '700' }}>
          {primary}
        </UIText>
        <UIText variant="caption" tone="muted" numberOfLines={1} style={{ marginTop: 1 }}>
          {secondary}
        </UIText>
      </View>
      <View style={[styles.checkbox, done && { backgroundColor: accent, borderColor: accent }]}>
        {done ? <UIText variant="caption" color={palette.white} style={{ fontWeight: '800' }}>✓</UIText> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: palette.surfaceAlt, padding: 18 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countCircle: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: 8,
    backgroundColor: palette.surface
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 15,
    paddingVertical: 13,
    backgroundColor: palette.surface
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line },
  checkbox: {
    width: 23,
    height: 23,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: palette.line,
    alignItems: 'center',
    justifyContent: 'center'
  }
});
