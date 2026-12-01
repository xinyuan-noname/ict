import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  activeStreak,
  enabledSets,
  setsDayTotals,
  visibleGroups,
  type CheckLogs,
  type CheckUnits
} from '../../model/checkUnit';
import { loadTempTasks, saveTempTasks } from '../../check/tempTaskStore';
import {
  clampTempTarget,
  decrementTempTask,
  incrementTempTask,
  tempTaskDone,
  tempTaskProgress,
  tempTaskRemaining,
  tempTaskStats,
  type TempTask
} from '../../model/tempTask';
import { TempTaskSheet, type TempTaskDraft } from '../../components/TempTaskSheet';
import { formatMonthDay, weekdayOf } from '../../shared/format';
import { CheckSetCard } from './checkUi';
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
import { palette, radius, space, useTheme } from '../../ui/theme';

export interface TodayPageProps {
  units: CheckUnits;
  logs: CheckLogs;
  today: string;
  onToggleCheck: (checkId: string, day: string) => void;
  onOpenManager: () => void;
  onCreateSet: () => void;
}

/** 今日：只汇总已开启 check 集的 check；统计不进入这一页。 */
export function TodayPage({
  units,
  logs,
  today,
  onToggleCheck,
  onOpenManager,
  onCreateSet
}: TodayPageProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const deep = feature.custom.deep;
  const groups = visibleGroups(units);
  const visibleSets = enabledSets(units);
  const totals = setsDayTotals(visibleSets, logs, today);
  const streak = activeStreak(units, logs, today);
  const ratio = totals.total > 0 ? totals.done / totals.total : 0;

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

  const toggleTempTask = (task: TempTask): void => {
    mutateTempTasks((prev) =>
      prev.map((item) => {
        if (item.id !== task.id) {
          return item;
        }
        if (tempTaskDone(item)) {
          return { ...item, doneCount: 0, updatedAt: new Date().toISOString() };
        }
        return incrementTempTask(item);
      })
    );
  };

  const undoOneTempTask = (task: TempTask): void => {
    mutateTempTasks((prev) =>
      prev.map((item) => (item.id === task.id ? decrementTempTask(item) : item))
    );
  };

  const deleteTempTask = (task: TempTask): void => {
    mutateTempTasks((prev) => prev.filter((item) => item.id !== task.id));
    closeTempSheet();
  };

  const summary =
    totals.total === 0
      ? '还没有 check 条目，新建一个 check 集开始记录'
      : totals.done === totals.total
        ? '今天的 check 全部完成'
        : `还有 ${totals.total - totals.done} 条 check 待完成`;

  const emptyState = units.sets.length === 0 ? (
    <Surface tone="soft" style={styles.emptyCard}>
      <IconBadge icon="✨" accent={accent} size={52} />
      <UIText variant="h2" style={{ marginTop: 14 }}>
        还没有 check 集
      </UIText>
      <UIText variant="small" tone="muted" align="center" style={styles.emptyText}>
        清单本质上就是一个 check 条目集合。{'\n'}
        先建一个 check 集，再把每天要做的事写进去。
      </UIText>
      <AppButton
        label="＋ 新建 check 集"
        accent={accent}
        onPress={onCreateSet}
        fullWidth
        style={{ marginTop: 16 }}
      />
      <AppButton
        label="打开管理"
        variant="ghost"
        accent={accent}
        onPress={onOpenManager}
        fullWidth
        style={{ marginTop: 6 }}
      />
    </Surface>
  ) : visibleSets.length === 0 ? (
    <Surface tone="soft" style={styles.emptyCard}>
      <IconBadge icon="☰" accent={palette.muted} size={52} />
      <UIText variant="h2" style={{ marginTop: 14 }}>
        所有 check 集都已关闭
      </UIText>
      <UIText variant="small" tone="muted" align="center" style={styles.emptyText}>
        打开管理，把需要的 check 集打开。
      </UIText>
      <AppButton
        label="打开管理"
        accent={accent}
        onPress={onOpenManager}
        fullWidth
        style={{ marginTop: 16 }}
      />
    </Surface>
  ) : null;

  return (
    <>
      <PageScroll>
        <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
          <View style={styles.hero}>
            <View style={styles.heroTop}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Pill label="今日汇总" accent={accent} dot />
                <UIText variant="h1" style={{ marginTop: 8 }} numberOfLines={1}>
                  {formatMonthDay(today)}
                </UIText>
                <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
                  {weekdayOf(today)} · {today.slice(0, 4)}
                </UIText>
              </View>
              <View style={styles.countCircle}>
                <UIText variant="h2" color={deep}>
                  {totals.done}
                </UIText>
                <UIText variant="caption" tone="muted">
                  / {totals.total}
                </UIText>
              </View>
            </View>
            <UIText variant="small" tone="muted" style={{ marginTop: 8 }}>
              {summary}
            </UIText>
            <View style={{ marginTop: 12 }}>
              <ProgressBar ratio={ratio} color={accent} height={8} />
            </View>
            <View style={styles.statRow}>
              <StatTile value={totals.done} label="今日完成" accent={deep} />
              <StatTile value={Math.max(0, totals.total - totals.done)} label="待完成" accent={deep} />
              <StatTile value={streak} unit="天" label="连续打卡" accent={deep} />
            </View>
          </View>
        </Surface>

        {groups.length > 0 ? (
          <>
            <SectionHeader
              title="今日 check"
              caption={`${totals.done}/${totals.total} 条完成 · 勾选即记录到今天`}
              style={{ marginTop: 22 }}
            />
            {groups.map((group) => (
              <View key={group.category.id}>
                {groups.length > 1 ? (
                  <View style={styles.groupHead}>
                    <UIText variant="caption" color={accent} style={styles.groupName}>
                      {group.category.icon} {group.category.name}
                    </UIText>
                    <UIText variant="caption" tone="faint">
                      {group.sets.length} 个 check 集
                    </UIText>
                  </View>
                ) : null}
                {group.sets.map((set) => (
                  <CheckSetCard
                    key={set.id}
                    set={set}
                    logs={logs}
                    day={today}
                    accent={accent}
                    onToggle={(checkId) => onToggleCheck(checkId, today)}
                  />
                ))}
              </View>
            ))}
            <AppButton
              label="管理 check 集"
              variant="ghost"
              accent={accent}
              onPress={onOpenManager}
              fullWidth
              style={{ marginTop: 4 }}
            />
          </>
        ) : (
          emptyState
        )}

        <SectionHeader
          title="临时项"
          caption={
            todayTempTasks.length > 0
              ? `${tempStats.doneItems}/${tempStats.totalItems} 件完成 · 不算进今日 check`
              : '只对今天生效；不算进今日 check'
          }
          actionLabel="＋ 添加"
          onAction={openTempCreator}
          accent={accent}
          style={{ marginTop: 24 }}
        />
        {todayTempTasks.length === 0 ? (
          <Surface tone="soft" style={styles.tempEmpty}>
            <UIText variant="small" tone="muted" align="center" style={{ lineHeight: 19 }}>
              取快递、给家里打电话……{'\n'}今天额外要做的事记成临时项。
            </UIText>
            <AppButton
              label="＋ 新建临时项"
              variant="soft"
              accent={accent}
              size="sm"
              onPress={openTempCreator}
              style={{ marginTop: 10 }}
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
                    <IconBadge icon="📌" accent={done ? palette.success : accent} size={30} />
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
                        style={styles.tempSub}
                      >
                        {done
                          ? `今天 ${task.target} 次已完成`
                          : task.target > 1
                            ? `已完成 ${task.doneCount}/${task.target} 次 · 还差 ${tempTaskRemaining(task)} 次`
                            : '今天还没完成'}
                      </UIText>
                      {task.target > 1 ? (
                        <View style={{ marginTop: 6 }}>
                          <ProgressBar
                            ratio={tempTaskProgress(task)}
                            color={done ? palette.success : accent}
                            height={4}
                          />
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                  <View style={styles.tempControls}>
                    {task.target > 1 && task.doneCount > 0 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`撤销一次 ${task.title}`}
                        onPress={() => undoOneTempTask(task)}
                        style={({ pressed }) => [styles.tempStep, pressed && { opacity: 0.6 }]}
                      >
                        <UIText variant="bodyStrong" tone="muted" style={styles.stepGlyph}>
                          −
                        </UIText>
                      </Pressable>
                    ) : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={done ? `${task.title} 已完成` : `记录一次 ${task.title}`}
                      onPress={() => toggleTempTask(task)}
                      style={({ pressed }) => [
                        styles.tempStep,
                        styles.tempStepPrimary,
                        {
                          backgroundColor: done ? palette.success : accent,
                          borderColor: done ? palette.success : accent
                        },
                        pressed && { opacity: 0.75 }
                      ]}
                    >
                      <UIText variant="bodyStrong" color={palette.white} style={styles.stepGlyph}>
                        {done ? '✓' : '＋'}
                      </UIText>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </Surface>
        )}

        <UIText variant="caption" tone="faint" align="center" style={styles.footerHint}>
          今日只汇总已开启的 check 集；统计在「统计」页单独记录。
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

const styles = StyleSheet.create({
  hero: { backgroundColor: palette.surfaceAlt, padding: 18 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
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
  statRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginBottom: 7,
    marginTop: 2
  },
  groupName: { fontWeight: '800' },
  emptyCard: { alignItems: 'center', paddingVertical: 28, marginTop: 18 },
  emptyText: { marginTop: 6, lineHeight: 20 },
  tempEmpty: { alignItems: 'center', paddingVertical: 18 },
  tempRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 12,
    paddingVertical: 11,
    backgroundColor: palette.surface
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line },
  tempMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tempSub: { marginTop: 2, fontWeight: '700' },
  tempControls: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  tempStep: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center'
  },
  tempStepPrimary: { width: 34, height: 34, borderRadius: 17 },
  stepGlyph: { fontSize: 16, lineHeight: 20, marginTop: -1 },
  footerHint: { marginTop: 18, marginBottom: 4, lineHeight: 17 }
});
