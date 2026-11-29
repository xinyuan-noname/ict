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
import { loadTempTasks, saveTempTasks } from '../check/tempTaskStore';
import {
  clampTempTarget,
  decrementTempTask,
  incrementTempTask,
  tempTaskDone,
  tempTaskProgress,
  tempTaskRemaining,
  tempTaskStats,
  type TempTask
} from '../model/tempTask';
import { TempTaskSheet, type TempTaskDraft } from '../components/TempTaskSheet';
import { CHECKLIST_METRICS } from '../check/checklistRegistry';
import { ENGLISH_SKILLS } from '../model/englishChecklist';
import {
  AppButton,
  IconBadge,
  PageScroll,
  Pill,
  ProgressBar,
  SectionHeader,
  Segmented,
  StatTile,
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
  const [view, setView] = useState<'today' | 'temp'>('today');
  const [tempTasks, setTempTasks] = useState<TempTask[]>([]);
  const [tempSheetOpen, setTempSheetOpen] = useState(false);
  const [editingTempTask, setEditingTempTask] = useState<TempTask | null>(null);

  useEffect(() => {
    void loadTempTasks().then(setTempTasks);
  }, []);

  const todayTempTasks = tempTasks.filter((task) => task.day === today);
  const tempStats = tempTaskStats(todayTempTasks);

  const mutateTempTasks = (updater: (prev: TempTask[]) => TempTask[]): void => {
    setTempTasks((prev) => {
      const next = updater(prev);
      void saveTempTasks(next);
      return next;
    });
  };

  const openTempCreator = (): void => {
    setEditingTempTask(null);
    setTempSheetOpen(true);
  };

  const openTempEditor = (task: TempTask): void => {
    setEditingTempTask(task);
    setTempSheetOpen(true);
  };

  const closeTempSheet = (): void => {
    setTempSheetOpen(false);
    setEditingTempTask(null);
  };

  const submitTempTask = (draft: TempTaskDraft): void => {
    const target = clampTempTarget(draft.target);
    const now = new Date().toISOString();
    if (editingTempTask) {
      const editingId = editingTempTask.id;
      mutateTempTasks((prev) =>
        prev.map((task) => {
          if (task.id !== editingId) {
            return task;
          }
          const next: TempTask = {
            ...task,
            title: draft.title,
            target,
            doneCount: Math.min(task.doneCount, target),
            updatedAt: now
          };
          if (draft.note) {
            next.note = draft.note;
          } else {
            delete next.note;
          }
          return next;
        })
      );
    } else {
      mutateTempTasks((prev) => [
        {
          id: `tmp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          day: today,
          title: draft.title,
          target,
          doneCount: 0,
          ...(draft.note ? { note: draft.note } : {}),
          createdAt: now,
          updatedAt: now
        },
        ...prev
      ]);
    }
    closeTempSheet();
  };

  const adjustTempTask = (task: TempTask, delta: 1 | -1): void => {
    mutateTempTasks((prev) =>
      prev.map((item) =>
        item.id === task.id ? (delta > 0 ? incrementTempTask(item) : decrementTempTask(item)) : item
      )
    );
  };

  const deleteTempTask = (task: TempTask): void => {
    mutateTempTasks((prev) => prev.filter((item) => item.id !== task.id));
    closeTempSheet();
  };

  const topTabs = (
    <Segmented
      options={[
        { key: 'today', label: '今日' },
        { key: 'temp', label: '临时项' }
      ]}
      value={view}
      onChange={(next) => setView(next as 'today' | 'temp')}
      accent={feature.custom.main}
      compact
      style={{ marginBottom: 12 }}
    />
  );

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
          primary: `今日 ${sportToday.length} 条`,
          secondary: CHECKLIST_METRICS.record.label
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

  if (view === 'temp') {
    const accent = feature.custom.main;
    const tempSummary =
      tempStats.totalItems === 0
        ? '按次打卡：设定今天要做几次，每完成一次就点一下 ＋。'
        : tempStats.doneItems === tempStats.totalItems
          ? `今天的临时项全部完成，共打卡 ${tempStats.doneTimes} 次。`
          : `还剩 ${tempStats.totalTimes - tempStats.doneTimes} 次打卡，完成 ${tempStats.totalItems - tempStats.doneItems} 件临时项。`;
    return (
      <>
        <PageScroll>
          {topTabs}
          <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
            <View style={styles.tempHero}>
              <View style={styles.tempHeroTop}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Pill label="临时项 · 仅今日" accent={accent} dot />
                  <UIText variant="h1" style={{ marginTop: 8 }}>
                    今天额外的事
                  </UIText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="新建临时项"
                  onPress={openTempCreator}
                  style={({ pressed }) => [
                    styles.tempAddButton,
                    { backgroundColor: accent },
                    pressed && { opacity: 0.78 }
                  ]}
                >
                  <UIText variant="h2" color={palette.white} style={styles.tempAddGlyph}>
                    ＋
                  </UIText>
                </Pressable>
              </View>
              <UIText variant="small" tone="muted" style={{ marginTop: 4, lineHeight: 19 }}>
                {tempSummary}
              </UIText>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <StatTile
                  value={`${tempStats.doneItems}/${tempStats.totalItems}`}
                  unit="件"
                  label="今日完成"
                  accent={feature.custom.deep}
                />
                <StatTile
                  value={`${tempStats.doneTimes}/${tempStats.totalTimes}`}
                  unit="次"
                  label="打卡进度"
                  accent={feature.custom.deep}
                />
              </View>
              <View style={{ marginTop: 12 }}>
                <ProgressBar ratio={tempStats.ratio} color={accent} height={8} />
              </View>
            </View>
          </Surface>

          <SectionHeader
            title="今日临时项"
            caption={
              tempStats.totalItems === 0
                ? '还没有临时项'
                : `${tempStats.doneItems}/${tempStats.totalItems} 件完成 · ${tempStats.doneTimes}/${tempStats.totalTimes} 次`
            }
            style={{ marginTop: 22 }}
          />

          {todayTempTasks.length === 0 ? (
            <Surface tone="soft" style={{ alignItems: 'center', paddingVertical: 26 }}>
              <IconBadge icon="📌" accent={accent} size={48} />
              <UIText variant="title" style={{ marginTop: 12 }}>
                今天还没有临时项
              </UIText>
              <UIText variant="small" tone="muted" align="center" style={{ marginTop: 5, lineHeight: 19 }}>
                取快递、买水、给家里打电话……{'\n'}设定今天要做几次，每完成一次点一下 ＋。
              </UIText>
              <AppButton
                label="＋ 新建临时项"
                accent={accent}
                onPress={openTempCreator}
                style={{ marginTop: 16 }}
              />
            </Surface>
          ) : (
            <Surface padding={0} style={{ overflow: 'hidden' }}>
              {todayTempTasks.map((task, index) => {
                const done = tempTaskDone(task);
                return (
                  <View
                    key={task.id}
                    style={[styles.tempRow, index < todayTempTasks.length - 1 && styles.rowBorder]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`编辑临时项 ${task.title}`}
                      onPress={() => openTempEditor(task)}
                      style={({ pressed }) => [styles.tempMain, pressed && { opacity: 0.7 }]}
                    >
                      <IconBadge icon="📌" accent={done ? palette.success : accent} size={32} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <UIText
                          variant="bodyStrong"
                          numberOfLines={2}
                          style={{ textDecorationLine: done ? 'line-through' : 'none' }}
                        >
                          {task.title}
                        </UIText>
                        <UIText
                          variant="caption"
                          color={done ? palette.muted : accent}
                          numberOfLines={1}
                          style={{ marginTop: 2, fontWeight: '700' }}
                        >
                          {done
                            ? `今天 ${task.target} 次已完成`
                            : `已完成 ${task.doneCount}/${task.target} 次 · 还差 ${tempTaskRemaining(task)} 次`}
                        </UIText>
                        {task.note ? (
                          <UIText variant="caption" tone="muted" numberOfLines={1} style={{ marginTop: 1 }}>
                            {task.note}
                          </UIText>
                        ) : null}
                        <View style={{ marginTop: 6 }}>
                          <ProgressBar
                            ratio={tempTaskProgress(task)}
                            color={done ? palette.success : accent}
                            height={4}
                          />
                        </View>
                      </View>
                    </Pressable>
                    <View style={styles.tempControls}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`撤销一次 ${task.title}`}
                        disabled={task.doneCount === 0}
                        onPress={() => adjustTempTask(task, -1)}
                        style={({ pressed }) => [
                          styles.tempStep,
                          task.doneCount === 0 && { opacity: 0.32 },
                          pressed && task.doneCount > 0 && { opacity: 0.6 }
                        ]}
                      >
                        <UIText variant="bodyStrong" tone="muted" style={styles.tempStepGlyph}>
                          −
                        </UIText>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={done ? `${task.title} 已完成` : `记录一次 ${task.title}`}
                        disabled={done}
                        onPress={() => adjustTempTask(task, 1)}
                        style={({ pressed }) => [
                          styles.tempStep,
                          styles.tempStepPrimary,
                          {
                            backgroundColor: done ? palette.success : accent,
                            borderColor: done ? palette.success : accent
                          },
                          pressed && !done && { opacity: 0.72 }
                        ]}
                      >
                        <UIText variant="bodyStrong" color={palette.white} style={styles.tempStepGlyph}>
                          {done ? '✓' : '＋'}
                        </UIText>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </Surface>
          )}

          <UIText variant="caption" tone="faint" align="center" style={{ marginTop: 16, lineHeight: 17 }}>
            点条目可修改今天的目标次数或删除；临时项只对今天生效。
          </UIText>
        </PageScroll>
        <TempTaskSheet
          visible={tempSheetOpen}
          task={editingTempTask}
          accent={accent}
          onClose={closeTempSheet}
          onSubmit={submitTempTask}
          onDelete={deleteTempTask}
        />
      </>
    );
  }

  if (totalCount === 0) {
    return (
      <PageScroll>
        {topTabs}
        <Surface tone="soft" style={{ alignItems: 'center', paddingVertical: 30 }}>
          <IconBadge icon="☀" accent={feature.custom.main} size={52} />
          <UIText variant="h2" style={{ marginTop: 14 }}>今天还没有今日事项</UIText>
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
      {topTabs}
      <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View>
              <Pill label="今日汇总" accent={feature.custom.main} dot />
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
                secondary={`${rowStageText(row)} · 截止 ${row.state.plan.deadline ?? '未设置'}`}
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
                secondary={`${rowStageText(row)} · ${rowMetricLabel(row)}`}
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
        今日汇总今日基础清单，以及已创建的截止清单和生成清单；勾选会在对应清单内同步进度。
      </UIText>
    </PageScroll>
  );
}

function rowStageText(row: DailyRow): string {
  return row.keys.length > 1 ? `${row.doneStages}/${row.keys.length} 阶段` : row.done ? '已完成' : '待完成';
}

function rowMetricLabel(row: DailyRow): string {
  const skillMetric = row.state.plan.skills.find((skill) => skill.name === row.skillName)?.metric;
  return customPlanMetricLabel(skillMetric ?? row.state.plan.metric);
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
  tempHero: { backgroundColor: palette.surfaceAlt, padding: 18 },
  tempHeroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  tempAddButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center'
  },
  tempAddGlyph: { fontSize: 24, lineHeight: 28, marginTop: -1, fontWeight: '800' },
  tempRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 15,
    paddingRight: 12,
    paddingVertical: 12,
    backgroundColor: palette.surface
  },
  tempMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 11 },
  tempControls: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  tempStep: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center'
  },
  tempStepPrimary: { width: 36, height: 36, borderRadius: 18 },
  tempStepGlyph: { fontSize: 17, lineHeight: 20, marginTop: -1 },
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
