import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  ITEM_SLOTS,
  activeItems,
  categoryById,
  completedOn,
  completionStreak,
  createItem,
  monthCompletedByDay,
  overdueItems,
  plannedOn,
  scheduledOn,
  setById,
  type Item,
  type ItemCategory,
  type ItemSet,
  type ItemsState
} from '../../model/item';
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
import { ItemRow } from '../items/itemUi';
import { ItemSheet, type ItemDraft } from '../items/ItemSheet';
import { ArrangeSheet } from './ArrangeSheet';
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
  state: ItemsState;
  today: string;
  showCompleted: boolean;
  showOverdue: boolean;
  onToggleItem: (itemId: string, day: string) => void;
  onOpenItem: (itemId: string) => void;
  onSaveItem: (item: Item) => void;
}

/** 日历：按天回看完成的条目，也可以给计划日的条目补完成。 */
export function CalendarPage({
  state,
  today,
  showCompleted,
  showOverdue,
  onToggleItem,
  onOpenItem,
  onSaveItem
}: CalendarPageProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const deep = feature.custom.deep;
  const [month, setMonth] = useState<string>(monthOf(today));
  const [selectedDay, setSelectedDay] = useState<string>(today);
  const [arrangeOpen, setArrangeOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const createScheduleDays = useMemo(() => [selectedDay], [selectedDay]);

  const cells = useMemo(() => monthCells(month), [month]);
  const sourceItems = useMemo(() => activeItems(state, today), [state, today]);
  const doneByDay = useMemo(
    () => monthCompletedByDay(sourceItems, month),
    [sourceItems, month]
  );
  const overdue = useMemo(() => overdueItems(sourceItems, today), [sourceItems, today]);
  const overdueDays = useMemo(
    () => new Set(overdue.flatMap((item) => (item.dueDay ? [item.dueDay] : []))),
    [overdue]
  );
  const weeks = useMemo(() => {
    const rows: (typeof cells)[] = [];
    for (let index = 0; index < cells.length; index += 7) {
      rows.push(cells.slice(index, index + 7));
    }
    return rows;
  }, [cells]);

  const monthTotal = Object.values(doneByDay).reduce((sum, value) => sum + value, 0);
  const activeDays = Object.values(doneByDay).filter((value) => value > 0).length;
  const streak = completionStreak(sourceItems, today);
  const currentMonth = monthOf(today);
  const canGoNext = month < currentMonth;
  const selectedFuture = isFutureDay(selectedDay, today);
  const completed = completedOn(sourceItems, selectedDay);
  const planned = useMemo(() => {
    const map = new Map<string, Item>();
    for (const item of plannedOn(sourceItems, selectedDay)) {
      map.set(item.id, item);
    }
    for (const item of scheduledOn(sourceItems, selectedDay)) {
      map.set(item.id, item);
    }
    return [...map.values()];
  }, [sourceItems, selectedDay]);
  const plannedGroups = useMemo(
    () =>
      ITEM_SLOTS.map((slot) => ({
        slot: slot.key,
        label: slot.label,
        items: planned.filter((item) => {
          const scheduled = item.scheduleDays?.includes(selectedDay) ?? false;
          return (scheduled ? item.slot ?? 'anytime' : 'anytime') === slot.key;
        })
      })).filter((group) => group.items.length > 0),
    [planned, selectedDay]
  );

  const categoryOf = (item: Item): ItemCategory[] =>
    item.categoryIds.flatMap((id) => {
      const category = categoryById(state, id);
      return category ? [category] : [];
    });
  const setOf = (item: Item): ItemSet | undefined =>
    item.setId ? setById(state, item.setId) : undefined;

  const renderItems = (items: Item[], allowToggle = true): React.JSX.Element => (
    <Surface padding={0} style={{ overflow: 'hidden' }}>
      {items.map((item, index) => (
        <ItemRow
          key={item.id}
          item={item}
          categories={categoryOf(item)}
          {...(setOf(item) ? { set: setOf(item) } : {})}
          onToggle={() => {
            if (allowToggle) {
              onToggleItem(item.id, selectedDay);
            }
          }}
          onOpen={() => onOpenItem(item.id)}
          last={index === items.length - 1}
        />
      ))}
    </Surface>
  );

  const openCreate = (): void => setCreateOpen(true);

  const submitCreate = (draft: ItemDraft): void => {
    const categoryIcon = draft.categoryIds
      .map((id) => categoryById(state, id)?.icon)
      .find(Boolean);
    onSaveItem(
      createItem({
        title: draft.title,
        categoryIds: draft.categoryIds,
        ...(draft.scheduleDays.length > 0
          ? { scheduleDays: draft.scheduleDays, slot: draft.slot }
          : {}),
        ...(draft.setId ? { setId: draft.setId } : {}),
        ...(draft.dueDay ? { dueDay: draft.dueDay } : {}),
        ...(draft.note ? { note: draft.note } : {}),
        ...(categoryIcon ? { icon: categoryIcon } : {})
      })
    );
    setCreateOpen(false);
  };

  return (
    <>
      <PageScroll>
      <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
        <View style={styles.monthHead}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="上个月"
            onPress={() => setMonth((prev) => shiftMonth(prev, -1))}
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
            onPress={() => setMonth((prev) => shiftMonth(prev, 1))}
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
                    accessibilityLabel={`${cell.day}，完成 ${done} 条条目`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setSelectedDay(cell.day);
                      if (!cell.inMonth) {
                        setMonth(monthOf(cell.day));
                      }
                    }}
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
                    {showOverdue && overdueDays.has(cell.day) ? (
                      <View
                        style={[
                          styles.overdueDot,
                          { backgroundColor: selected ? palette.white : palette.danger }
                        ]}
                      />
                    ) : null}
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

        <View style={styles.legendRow}>
          <View style={[styles.legendDot, { backgroundColor: palette.danger }]} />
          <UIText variant="caption" tone="muted">过期</UIText>
          <View style={[styles.legendDot, { backgroundColor: accent }]} />
          <UIText variant="caption" tone="muted">完成</UIText>
        </View>

        <View style={styles.monthStats}>
          <StatTile value={monthTotal} label="本月完成" accent={deep} />
          <StatTile value={activeDays} unit="天" label="活跃天数" accent={deep} />
          <StatTile value={streak} unit="天" label="连续完成" accent={deep} />
        </View>
        {month !== currentMonth ? (
          <View style={styles.todayRow}>
            <AppButton
              label="回到今天"
              variant="soft"
              accent={accent}
              size="sm"
              onPress={() => {
                setMonth(currentMonth);
                setSelectedDay(today);
              }}
            />
          </View>
        ) : null}
      </Surface>

      {showOverdue && overdue.length > 0 ? (
        <Surface tone="soft" style={styles.overdueCard}>
          <View style={styles.overdueHead}>
            <UIText variant="bodyStrong" color={palette.danger}>
              ⚠ {overdue.length} 条条目已过期
            </UIText>
            <UIText variant="caption" tone="muted">
              计划日已过，仍在待完成
            </UIText>
          </View>
          {overdue.slice(0, 4).map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`完成过期条目 ${item.title}`}
              onPress={() => onToggleItem(item.id, today)}
              style={({ pressed }) => [styles.overdueRow, pressed && { opacity: 0.65 }]}
            >
              <View style={styles.overdueMark}>
                <UIText variant="caption" color={palette.white} style={{ fontWeight: '800' }}>
                  !
                </UIText>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <UIText variant="small" numberOfLines={1}>
                  {item.title}
                </UIText>
                <UIText variant="caption" color={palette.danger}>
                  计划 {dayLabel(item.dueDay ?? today)} · 点此完成
                </UIText>
              </View>
              <UIText variant="caption" tone="faint">
                完成 ›
              </UIText>
            </Pressable>
          ))}
          {overdue.length > 4 ? (
            <UIText variant="caption" tone="muted" style={{ marginTop: 4 }}>
              还有 {overdue.length - 4} 条，去条目页查看。
            </UIText>
          ) : null}
        </Surface>
      ) : null}

      <SectionHeader
        title={`${dayLabel(selectedDay)} · ${weekdayLabel(selectedDay)}`}
        caption={
          selectedFuture
            ? '未来日期：可以看计划，完成后回到当天再勾'
            : `${showCompleted ? `完成 ${completed.length} 条` : ''}${
                planned.length > 0
                  ? `${showCompleted ? ' · ' : ''}计划 ${planned.length} 条`
                  : ''
              }`
        }
        actionLabel={selectedDay === today ? undefined : '回到今天'}
        onAction={
          selectedDay === today
            ? undefined
            : () => {
                setMonth(currentMonth);
                setSelectedDay(today);
              }
        }
        accent={accent}
        style={{ marginTop: 22 }}
      />

      {state.items.length > 0 ? (
        <View style={styles.dayCreateRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="日历新建条目"
            onPress={openCreate}
            style={({ pressed }) => [pressed && { opacity: 0.6 }]}
          >
            <UIText variant="caption" color={accent} style={{ fontWeight: '700' }}>
              ＋ 新建条目
            </UIText>
          </Pressable>
        </View>
      ) : null}

      {state.items.length === 0 ? (
        <Surface tone="soft" style={styles.emptyCard}>
            <IconBadge icon="历" accent={accent} size={48} />
          <UIText variant="h2" style={{ marginTop: 12 }}>
            还没有条目
          </UIText>
          <UIText variant="small" tone="muted" align="center" style={{ marginTop: 5, lineHeight: 19 }}>
            新建条目并设置计划日，或完成后回到这里回看。
          </UIText>
          <AppButton
            label="＋ 新建条目"
            accent={accent}
            onPress={openCreate}
            fullWidth
            style={{ marginTop: 14 }}
          />
        </Surface>
      ) : (
        <>
          <View style={{ marginBottom: 12 }}>
            <ProgressBar
              ratio={
                (showCompleted ? completed.length : 0) + planned.length > 0
                  ? (showCompleted ? completed.length : 0) /
                    ((showCompleted ? completed.length : 0) + planned.length)
                  : 0
              }
              color={accent}
              height={5}
            />
          </View>

          {showCompleted && completed.length > 0 ? (
            <>
              <UIText variant="caption" color={palette.success} style={styles.groupTitle}>
                ✓ 这天完成
              </UIText>
              {renderItems(completed)}
            </>
          ) : null}

          {planned.length > 0 ? (
            <>
              <View style={styles.planHead}>
                <UIText variant="caption" color={accent} style={styles.groupTitle}>
                  计划条目
                </UIText>
                {selectedDay >= today ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setArrangeOpen(true)}
                    style={({ pressed }) => [pressed && { opacity: 0.6 }]}
                  >
                    <UIText variant="caption" color={accent} style={{ fontWeight: '700' }}>
                      ＋ 安排
                    </UIText>
                  </Pressable>
                ) : null}
              </View>
              {plannedGroups.map((group) => (
                <View key={group.slot} style={{ marginTop: 10 }}>
                  <UIText variant="caption" tone="muted" style={styles.slotLabel}>
                    {group.label}
                  </UIText>
                  {renderItems(group.items, !selectedFuture)}
                </View>
              ))}
            </>
          ) : selectedDay >= today ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setArrangeOpen(true)}
              style={({ pressed }) => [styles.arrangeEmpty, pressed && { opacity: 0.7 }]}
            >
              <UIText variant="caption" color={accent} style={{ fontWeight: '700' }}>
                ＋ 安排清单条目到这天
              </UIText>
            </Pressable>
          ) : null}

          {(!showCompleted || completed.length === 0) && planned.length === 0 ? (
            <Surface tone="soft" style={styles.emptyDay}>
              <UIText variant="small" tone="muted" align="center">
                这天没有完成记录，也没有计划条目。
              </UIText>
            </Surface>
          ) : null}

          <UIText variant="caption" tone="faint" align="center" style={styles.footerHint}>
            {selectedFuture
              ? '未来日期不能打卡；到当天再回来勾选。'
              : '点圆圈可以补记或取消完成；条目完成后会记录在这天。'}
          </UIText>
        </>
      )}
      </PageScroll>

      <ArrangeSheet
        visible={arrangeOpen}
        state={state}
        day={selectedDay}
        onClose={() => setArrangeOpen(false)}
        onSaveItem={onSaveItem}
      />
      <ItemSheet
        visible={createOpen}
        item={null}
        categories={state.categories}
        sets={state.sets}
        defaultDueDay={selectedDay}
        defaultScheduleDays={createScheduleDays}
        onClose={() => setCreateOpen(false)}
        onSubmit={submitCreate}
      />
    </>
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
    minHeight: 42,
    position: 'relative'
  },
  cellDate: { fontSize: 12, lineHeight: 17 },
  dotRow: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 8, marginTop: 2 },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    marginTop: 12
  },
  legendDot: { width: 5, height: 5, borderRadius: 3, marginLeft: 6 },
  overdueDot: {
    position: 'absolute',
    top: 6,
    right: 7,
    width: 5,
    height: 5,
    borderRadius: 3
  },
  overdueCard: { marginTop: 12, paddingVertical: 12 },
  overdueHead: { gap: 2, marginBottom: 8 },
  overdueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: palette.line
  },
  overdueMark: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: palette.danger,
    alignItems: 'center',
    justifyContent: 'center'
  },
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
  groupTitle: { fontWeight: '800', marginBottom: 7 },
  planHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16
  },
  slotLabel: { fontWeight: '700', marginBottom: 5 },
  arrangeEmpty: { alignItems: 'center', paddingVertical: 12 },
  dayCreateRow: { alignItems: 'flex-end', marginBottom: 6 },
  emptyCard: { alignItems: 'center', paddingVertical: 26 },
  emptyDay: { alignItems: 'center', paddingVertical: 20 },
  footerHint: { marginTop: 18, marginBottom: 4, lineHeight: 17 }
});
