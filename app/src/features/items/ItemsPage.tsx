import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  categoryById,
  createItem,
  itemSummary,
  itemsForCategory,
  setById,
  sortItems,
  type Item,
  type ItemsState
} from '../../model/item';
import { goalReminders } from '../../model/goalReminder';
import type { Statistic } from '../../model/statistic';
import { ItemSheet, type ItemDraft } from './ItemSheet';
import { CategoryFilterBar, ItemRow } from './itemUi';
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
import { palette, useTheme } from '../../ui/theme';

export interface ItemsPageProps {
  state: ItemsState;
  statistics: Statistic[];
  today: string;
  onSaveItem: (item: Item) => void;
  onDeleteItem: (itemId: string) => void;
  onToggleItem: (itemId: string, day: string) => void;
  onOpenStatistics: (statisticId: string) => void;
}

/** 条目：全部一次性任务；顶部按类别筛选，统计目标以提醒形式放在这里。 */
export function ItemsPage({
  state,
  statistics,
  today,
  onSaveItem,
  onDeleteItem,
  onToggleItem,
  onOpenStatistics
}: ItemsPageProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const deep = feature.custom.deep;
  const [filter, setFilter] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);

  const summary = itemSummary(state.items, today);
  const reminders = goalReminders(statistics, today);
  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const item of state.items) {
      if (item.categoryIds.length === 0) {
        result.__none__ = (result.__none__ ?? 0) + 1;
        continue;
      }
      for (const categoryId of item.categoryIds) {
        result[categoryId] = (result[categoryId] ?? 0) + 1;
      }
    }
    return result;
  }, [state.items]);
  const visibleItems = useMemo(
    () => sortItems(itemsForCategory(state.items, filter)),
    [state.items, filter]
  );
  const defaultCategoryId = filter && filter !== '__none__' ? filter : undefined;

  // 类别被删除 / 未分类条目清空后，筛选回落到「全部」。
  useEffect(() => {
    if (!filter) {
      return;
    }
    if (filter === '__none__') {
      if ((counts.__none__ ?? 0) === 0) {
        setFilter('');
      }
      return;
    }
    if (!state.categories.some((category) => category.id === filter)) {
      setFilter('');
    }
  }, [filter, counts.__none__, state.categories]);

  const openCreate = (): void => {
    setEditing(null);
    setSheetOpen(true);
  };

  const openEdit = (item: Item): void => {
    setEditing(item);
    setSheetOpen(true);
  };

  const closeSheet = (): void => {
    setSheetOpen(false);
    setEditing(null);
  };

  const submit = (draft: ItemDraft): void => {
    const base = editing;
    const categoryIcon = draft.categoryIds
      .map((id) => categoryById(state, id)?.icon)
      .find(Boolean);
    if (base) {
      const next: Item = {
        ...base,
        title: draft.title,
        categoryIds: draft.categoryIds
      };
      if (draft.setId) {
        next.setId = draft.setId;
      } else {
        delete next.setId;
      }
      if (draft.dueDay) {
        next.dueDay = draft.dueDay;
      } else {
        delete next.dueDay;
      }
      if (draft.note) {
        next.note = draft.note;
      } else {
        delete next.note;
      }
      if (categoryIcon) {
        next.icon = categoryIcon;
      }
      onSaveItem(next);
    } else {
      onSaveItem(
        createItem({
          title: draft.title,
          categoryIds: draft.categoryIds,
          ...(draft.setId ? { setId: draft.setId } : {}),
          ...(draft.dueDay ? { dueDay: draft.dueDay } : {}),
          ...(draft.note ? { note: draft.note } : {}),
          ...(categoryIcon ? { icon: categoryIcon } : {})
        })
      );
    }
    closeSheet();
  };

  const deleteItem = (item: Item): void => {
    onDeleteItem(item.id);
    closeSheet();
  };

  return (
    <>
      <PageScroll>
        <Surface tone="soft" style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <StatTile value={summary.open} label="待完成" accent={deep} />
            <StatTile value={summary.todayDone} label="今日完成" accent={deep} />
            <StatTile value={summary.total} label="全部条目" accent={deep} />
          </View>
          <UIText variant="caption" tone="muted" style={{ marginTop: 6 }}>
            条目是一次性任务；清单集负责把大目标拆成条目。
          </UIText>
        </Surface>

        <SectionHeader
          title="类别筛选"
          caption="一个条目可以有多个类别"
          accent={accent}
          style={{ marginTop: 20 }}
        />
        <CategoryFilterBar
          categories={state.categories}
          value={filter}
          counts={counts}
          total={state.items.length}
          hasUncategorized={(counts.__none__ ?? 0) > 0}
          onChange={setFilter}
        />

        {reminders.length > 0 ? (
          <>
            <SectionHeader
              title="统计提醒"
              caption="来自统计目标；数值在统计页记录"
              accent={accent}
              style={{ marginTop: 8 }}
            />
            <Surface padding={0} style={{ overflow: 'hidden' }}>
              {reminders.map((reminder, index) => (
                <Pressable
                  key={`${reminder.statistic.id}_${reminder.goal.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`打开统计 ${reminder.statistic.name}`}
                  onPress={() => onOpenStatistics(reminder.statistic.id)}
                  style={({ pressed }) => [
                    styles.reminderRow,
                    index < reminders.length - 1 && styles.rowBorder,
                    pressed && { opacity: 0.7 }
                  ]}
                >
                  <IconBadge
                    icon={reminder.statistic.icon}
                    accent={reminder.met ? palette.success : accent}
                    size={32}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <UIText variant="bodyStrong" numberOfLines={1}>
                      {reminder.title}
                    </UIText>
                    <UIText
                      variant="caption"
                      color={reminder.met ? palette.success : palette.muted}
                      numberOfLines={1}
                      style={{ marginTop: 2, fontWeight: reminder.met ? '700' : '400' }}
                    >
                      {reminder.detail}
                    </UIText>
                    <View style={{ marginTop: 6 }}>
                      <ProgressBar
                        ratio={reminder.ratio}
                        color={reminder.met ? palette.success : accent}
                        height={4}
                      />
                    </View>
                  </View>
                  <UIText variant="caption" tone="faint">
                    记录 ›
                  </UIText>
                </Pressable>
              ))}
            </Surface>
          </>
        ) : null}

        <SectionHeader
          title="条目"
          caption={
            visibleItems.length === 0
              ? '这个筛选下还没有条目'
              : `${visibleItems.length} 条 · 点圆圈完成，点标题编辑`
          }
          actionLabel="＋ 新建条目"
          onAction={openCreate}
          accent={accent}
          style={{ marginTop: 22 }}
        />

        {visibleItems.length === 0 ? (
          state.items.length === 0 ? (
            <Surface tone="soft" style={styles.emptyCard}>
              <IconBadge icon="✅" accent={accent} size={48} />
              <UIText variant="h2" style={{ marginTop: 12 }}>
                还没有条目
              </UIText>
              <UIText variant="small" tone="muted" align="center" style={{ marginTop: 5, lineHeight: 19 }}>
                把要做的事写成一条条目，可以选多个类别。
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
            <Surface tone="soft" style={styles.emptyCard}>
              <UIText variant="body" tone="muted">
                这个类别下还没有条目。
              </UIText>
              <AppButton
                label="＋ 新建条目"
                variant="soft"
                accent={accent}
                size="sm"
                onPress={openCreate}
                style={{ marginTop: 10 }}
              />
            </Surface>
          )
        ) : (
          <Surface padding={0} style={{ overflow: 'hidden' }}>
            {visibleItems.map((item, index) => (
              <ItemRow
                key={item.id}
                item={item}
                categories={item.categoryIds.flatMap((id) => {
                  const category = categoryById(state, id);
                  return category ? [category] : [];
                })}
                {...(item.setId ? { set: setById(state, item.setId) } : {})}
                onToggle={() => onToggleItem(item.id, today)}
                onOpen={() => openEdit(item)}
                last={index === visibleItems.length - 1}
              />
            ))}
          </Surface>
        )}

        <UIText variant="caption" tone="faint" align="center" style={styles.footerHint}>
          条目完成后会记录在今天，可在日历里回看；统计目标只在统计页记录数值。
        </UIText>
      </PageScroll>

      <ItemSheet
        visible={sheetOpen}
        item={editing}
        categories={state.categories}
        sets={state.sets}
        {...(defaultCategoryId ? { defaultCategoryId } : {})}
        onClose={closeSheet}
        onSubmit={submit}
        onDelete={deleteItem}
      />
    </>
  );
}

const styles = StyleSheet.create({
  summaryCard: { paddingVertical: 14 },
  summaryRow: { flexDirection: 'row', gap: 8 },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: palette.surface
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line },
  emptyCard: { alignItems: 'center', paddingVertical: 26 },
  footerHint: { marginTop: 18, marginBottom: 4, lineHeight: 17 }
});
