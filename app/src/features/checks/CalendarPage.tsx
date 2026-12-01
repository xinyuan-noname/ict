import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  activeStreak,
  enabledSets,
  monthDoneByDay,
  setsDayTotals,
  visibleGroups,
  type CheckLogs,
  type CheckUnits
} from '../../model/checkUnit';
import {
  MONTH_WEEKDAYS,
  dayLabel,
  isFutureDay,
  monthCells,
  monthOf,
  monthTitle,
  shiftMonth,
  weekdayLabel
} from '../../model/calendarMonth';
import { CheckSetCard } from './checkUi';
import {
  AppButton,
  IconBadge,
  PageScroll,
  ProgressBar,
  SectionHeader,
  StatTile,
  Surface,
  UIText
} from '../../ui/primitives';
import { palette, radius, space, useTheme } from '../../ui/theme';

export interface CalendarPageProps {
  units: CheckUnits;
  logs: CheckLogs;
  today: string;
  onToggleCheck: (checkId: string, day: string) => void;
  onOpenManager: () => void;
  onCreateSet: () => void;
}

/** 日历：月视图观察每天做了哪些 check，并支持补记。 */
export function CalendarPage({
  units,
  logs,
  today,
  onToggleCheck,
  onOpenManager,
  onCreateSet
}: CalendarPageProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const deep = feature.custom.deep;
  const [month, setMonth] = useState<string>(monthOf(today));
  const [selectedDay, setSelectedDay] = useState<string>(today);

  const cells = useMemo(() => monthCells(month), [month]);
  const doneByDay = useMemo(() => monthDoneByDay(units, logs, month), [units, logs, month]);
  const weeks = useMemo(() => {
    const rows: (typeof cells)[] = [];
    for (let index = 0; index < cells.length; index += 7) {
      rows.push(cells.slice(index, index + 7));
    }
    return rows;
  }, [cells]);

  const visibleSets = enabledSets(units);
  const monthTotal = Object.values(doneByDay).reduce((sum, value) => sum + value, 0);
  const activeDays = Object.values(doneByDay).filter((value) => value > 0).length;
  const streak = activeStreak(units, logs, today);
  const currentMonth = monthOf(today);
  const canGoNext = month < currentMonth;

  const dayTotals = setsDayTotals(visibleSets, logs, selectedDay);
  const dayGroups = visibleGroups(units);
  const selectedFuture = isFutureDay(selectedDay, today);

  const goMonth = (delta: number): void => {
    setMonth((prev) => shiftMonth(prev, delta));
  };

  const goToday = (): void => {
    setMonth(currentMonth);
    setSelectedDay(today);
  };

  const selectDay = (day: string, inMonth: boolean): void => {
    setSelectedDay(day);
    if (!inMonth) {
      setMonth(monthOf(day));
    }
  };

  return (
    <PageScroll>
      <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
        <View style={styles.monthHead}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="上个月"
            onPress={() => goMonth(-1)}
            hitSlop={8}
            style={({ pressed }) => [styles.monthArrow, pressed && { opacity: 0.6 }]}
          >
            <UIText variant="h2" tone="muted">
              ‹
            </UIText>
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <UIText variant="h2">{monthTitle(month)}</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 2 }}>
              {month === currentMonth ? '本月' : month > currentMonth ? '未来月份' : '历史月份'}
            </UIText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="下个月"
            disabled={!canGoNext}
            onPress={() => goMonth(1)}
            hitSlop={8}
            style={({ pressed }) => [
              styles.monthArrow,
              !canGoNext && { opacity: 0.28 },
              pressed && canGoNext && { opacity: 0.6 }
            ]}
          >
            <UIText variant="h2" tone="muted">
              ›
            </UIText>
          </Pressable>
        </View>

        <View style={styles.weekdayRow}>
          {MONTH_WEEKDAYS.map((label) => (
            <View key={label} style={styles.weekdayCell}>
              <UIText variant="caption" tone="faint" style={styles.weekdayText}>
                {label}
              </UIText>
            </View>
          ))}
        </View>

        <View style={styles.grid}>
          {weeks.map((week) => (
            <View key={week[0]?.day ?? 'week'} style={styles.weekRow}>
              {week.map((cell) => {
                const done = doneByDay[cell.day] ?? 0;
                const selected = cell.day === selectedDay;
                const isToday = cell.day === today;
                return (
                  <Pressable
                    key={cell.day}
                    accessibilityRole="button"
                    accessibilityLabel={`${cell.day}，完成 ${done} 条 check`}
                    accessibilityState={{ selected }}
                    onPress={() => selectDay(cell.day, cell.inMonth)}
                    style={({ pressed }) => [
                      styles.cell,
                      selected && { backgroundColor: accent },
                      isToday && !selected && { borderWidth: 1, borderColor: accent },
                      pressed && !selected && { backgroundColor: `${accent}12` }
                    ]}
                  >
                    <UIText
                      variant="caption"
                      color={
                        selected
                          ? palette.white
                          : isToday
                            ? accent
                            : cell.inMonth
                              ? palette.ink
                              : palette.faint
                      }
                      style={[styles.cellDate, selected && { fontWeight: '800' }]}
                    >
                      {cell.date}
                    </UIText>
                    <View style={styles.dotRow}>
                      {Array.from({ length: Math.min(done, 4) }).map((_, index) => (
                        <View
                          key={index}
                          style={[
                            styles.dot,
                            { backgroundColor: selected ? palette.white : accent }
                          ]}
                        />
                      ))}
                      {done > 4 ? (
                        <UIText
                          variant="caption"
                          color={selected ? palette.white : accent}
                          style={styles.dotMore}
                        >
                          +
                        </UIText>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        <View style={styles.monthStats}>
          <StatTile value={monthTotal} label="本月完成" accent={deep} />
          <StatTile value={activeDays} unit="天" label="活跃天数" accent={deep} />
          <StatTile value={streak} unit="天" label="连续打卡" accent={deep} />
        </View>
        {month !== currentMonth ? (
          <View style={styles.todayRow}>
            <AppButton
              label="回到今天"
              variant="soft"
              accent={accent}
              size="sm"
              onPress={goToday}
            />
          </View>
        ) : null}
      </Surface>

      <SectionHeader
        title={`${dayLabel(selectedDay)} · ${weekdayLabel(selectedDay)}`}
        caption={
          selectedFuture
            ? '未来日期还不能打 check'
            : `${dayTotals.done}/${dayTotals.total} 条完成 · 点条目可补记或取消`
        }
        actionLabel={selectedDay === today ? undefined : '回到今天'}
        onAction={selectedDay === today ? undefined : goToday}
        accent={accent}
        style={{ marginTop: 22 }}
      />

      {selectedFuture ? (
        <Surface tone="soft" style={styles.futureCard}>
          <IconBadge icon="🗓" accent={palette.faint} size={44} />
          <UIText variant="small" tone="muted" align="center" style={{ marginTop: 10, lineHeight: 19 }}>
            这一天还没到。{'\n'}到当天再回来勾选 check。
          </UIText>
        </Surface>
      ) : dayGroups.length === 0 ? (
        <Surface tone="soft" style={styles.emptyCard}>
          <IconBadge icon="✨" accent={accent} size={48} />
          <UIText variant="h2" style={{ marginTop: 12 }}>
            还没有 check 集
          </UIText>
          <UIText variant="small" tone="muted" align="center" style={{ marginTop: 5, lineHeight: 19 }}>
            新建 check 集后，每天的完成情况会出现在日历里。
          </UIText>
          <AppButton
            label="＋ 新建 check 集"
            accent={accent}
            onPress={onCreateSet}
            fullWidth
            style={{ marginTop: 14 }}
          />
        </Surface>
      ) : (
        <>
          <View style={{ marginBottom: 10 }}>
            <ProgressBar
              ratio={dayTotals.total > 0 ? dayTotals.done / dayTotals.total : 0}
              color={accent}
              height={5}
            />
          </View>
          {dayGroups.map((group) => (
            <View key={group.category.id}>
              {dayGroups.length > 1 ? (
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
                  day={selectedDay}
                  accent={accent}
                  onToggle={(checkId) => onToggleCheck(checkId, selectedDay)}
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
      )}

      <UIText variant="caption" tone="faint" align="center" style={styles.footerHint}>
        日历只记录 check；饮水、运动、花销这类数值在「统计」页记录。
      </UIText>
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  monthHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 6
  },
  monthArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceAlt
  },
  weekdayRow: { flexDirection: 'row', paddingTop: 10, paddingHorizontal: 8 },
  weekdayCell: { flex: 1, alignItems: 'center' },
  weekdayText: { fontWeight: '700' },
  grid: { paddingHorizontal: 8, paddingTop: 4, paddingBottom: 6 },
  weekRow: { flexDirection: 'row' },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 5,
    marginHorizontal: 1,
    borderRadius: 12,
    minHeight: 42
  },
  cellDate: { fontSize: 12, lineHeight: 17 },
  dotRow: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 8, marginTop: 2 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  dotMore: { fontSize: 7, lineHeight: 8, fontWeight: '800' },
  monthStats: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: space.lg,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: palette.line
  },
  todayRow: { alignItems: 'center', paddingBottom: 14 },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginBottom: 7,
    marginTop: 2
  },
  groupName: { fontWeight: '800' },
  futureCard: { alignItems: 'center', paddingVertical: 26 },
  emptyCard: { alignItems: 'center', paddingVertical: 26 },
  footerHint: { marginTop: 18, marginBottom: 4, lineHeight: 17 }
});
