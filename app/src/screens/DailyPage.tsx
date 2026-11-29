import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  customPeriodLabel,
  customSeriesNeeds,
  customPlanMetricLabel,
  type CustomPlanState,
  type CustomSeries
} from '../model/customPlan';
import { businessToday } from '../model/waterGoal';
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

export function DailyPage({
  plans,
  onChangePlan,
  onOpenSettings
}: {
  plans: CustomPlanState[];
  onChangePlan: (state: CustomPlanState) => void;
  onOpenSettings: () => void;
}): React.JSX.Element {
  const { feature } = useTheme();
  const today = businessToday();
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

  const rows = plans.flatMap((state) =>
    state.plan.skills
      .filter((skill) => skill.enabled !== false)
      .flatMap((skill) =>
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
  const doneCount = rows.filter((row) => row.done).length;
  const totalCount = rows.length;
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
            已开启的清单会汇总到这里。没有条目时，先创建一份清单。
          </UIText>
          <AppButton
            label="打开清单管理"
            onPress={onOpenSettings}
            fullWidth
            style={{ marginTop: 18 }}
          />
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

      {rows.length > 0 ? (
        <>
          <SectionHeader
            title="清单事项"
            caption={`${doneCount}/${rows.length} 项完成 · 勾选同步进度`}
            style={{ marginTop: 22 }}
          />
          <Surface padding={0} style={{ overflow: 'hidden' }}>
            {rows.map((row, index) => {
              const period = row.state.periodsBySkill[row.skillName] ?? row.state.plan.period;
              const metric =
                row.state.plan.skills.find((item) => item.name === row.skillName)?.metric ??
                row.state.plan.metric;
              const extra = [
                rowStageText(row),
                customPeriodLabel(period),
                customPlanMetricLabel(metric),
                row.state.plan.deadline ? `截止 ${row.state.plan.deadline}` : ''
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <DailyItemRow
                  key={`${row.state.plan.id}_${row.series.id}`}
                  icon={row.series.icon || '✓'}
                  accent={feature.custom.main}
                  title={row.series.name}
                  primary={`${row.state.plan.title} · ${row.skillName}`}
                  secondary={extra}
                  done={row.done}
                  role="checkbox"
                  last={index === rows.length - 1}
                  onPress={() => toggleRow(row)}
                />
              );
            })}
          </Surface>
        </>
      ) : null}

      <UIText variant="caption" tone="faint" align="center" style={{ marginTop: 18, lineHeight: 17 }}>
        今日只汇总已开启的清单；勾选会在对应清单内同步进度。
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
