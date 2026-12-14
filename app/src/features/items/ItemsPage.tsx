import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import {
  activeItems,
  categoryById,
  createItem,
  itemsForCategories,
  itemsVisibleOn,
  setById,
  sortItems,
  type Item,
  type ItemsState
} from '../../model/item';
import { ItemSheet, type ItemDraft } from './ItemSheet';
import { CategoryFilterBar, ItemRow } from './itemUi';
import {
  AppButton,
  IconBadge,
  PageScroll,
  SectionHeader,
  Surface,
  UIText
} from '../../ui/primitives';
import { useTheme } from '../../ui/theme';

export interface ItemsPageProps {
  state: ItemsState;
  today: string;
  onSaveItem: (item: Item) => void;
  onDeleteItem: (itemId: string) => void;
  onToggleItem: (itemId: string, day: string) => void;
}

/** 条目：全部一次性任务；顶部按类别筛选，统计目标以提醒形式放在这里。 */
export function ItemsPage({
  state,
  today,
  onSaveItem,
  onDeleteItem,
  onToggleItem
}: ItemsPageProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const [filter, setFilter] = useState<string[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);

  const active = useMemo(
    () => itemsVisibleOn(activeItems(state, today), today),
    [state, today]
  );
  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const item of active) {
      if (item.categoryIds.length === 0) {
        result.__none__ = (result.__none__ ?? 0) + 1;
        continue;
      }
      for (const categoryId of item.categoryIds) {
        result[categoryId] = (result[categoryId] ?? 0) + 1;
      }
    }
    return result;
  }, [active]);
  const visibleItems = useMemo(
    () => sortItems(itemsForCategories(active, filter)),
    [active, filter]
  );
  const defaultCategoryId =
    filter.length === 1 && filter[0] !== '__none__' ? filter[0] : undefined;

  // 类别被删除 / 未分类条目清空后，把失效的筛选去掉。
  useEffect(() => {
    setFilter((prev) => {
      const next = prev.filter((id) => {
        if (id === '__none__') {
          return (counts.__none__ ?? 0) > 0;
        }
        return state.categories.some((category) => category.id === id);
      });
      return next.length === prev.length ? prev : next;
    });
  }, [counts.__none__, state.categories]);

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
      if (draft.scheduleDays.length > 0) {
        next.scheduleDays = draft.scheduleDays;
        next.slot = draft.slot;
      } else {
        delete next.scheduleDays;
        delete next.slot;
      }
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
          ...(draft.scheduleDays.length > 0
            ? { scheduleDays: draft.scheduleDays, slot: draft.slot }
            : {}),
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
        <SectionHeader
          title="类别筛选"
          caption="一个条目可以有多个类别；筛选也可以多选"
          accent={accent}
          style={{ marginTop: 4 }}
        />
        <CategoryFilterBar
          categories={state.categories}
          value={filter}
          counts={counts}
          total={active.length}
          hasUncategorized={(counts.__none__ ?? 0) > 0}
          onChange={setFilter}
        />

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
          style={{ marginTop: 10 }}
        />

        {visibleItems.length === 0 ? (
          active.length === 0 ? (
            <Surface tone="soft" style={styles.emptyCard}>
              <IconBadge icon="条" accent={accent} size={48} />
              <UIText variant="h2" style={{ marginTop: 12 }}>
                还没有条目
              </UIText>
              <UIText variant="small" tone="muted" align="center" style={{ marginTop: 5, lineHeight: 19 }}>
                把要做的事写成一条条目，可以选多个类别。{'\n'}
                清单里的条目要先安排日期，才会出现在这里。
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
  emptyCard: { alignItems: 'center', paddingVertical: 26 },
  footerHint: { marginTop: 18, marginBottom: 4, lineHeight: 17 }
});
