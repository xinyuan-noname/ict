import React, { useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  categoryById,
  countItemsOfSet,
  createItem,
  createItemSet,
  itemsOfSet,
  setById,
  type Item,
  type ItemSet,
  type ItemsState
} from '../../model/item';
import { showDialog } from '../../components/AppDialog';
import { ItemSheet, type ItemDraft } from '../items/ItemSheet';
import { ItemRow } from '../items/itemUi';
import { ChapterSheet, type ChapterDraft } from './ChapterSheet';
import { SetSheet, type SetDraft } from './SetSheet';
import {
  AppButton,
  IconBadge,
  PageScroll,
  ProgressBar,
  SectionHeader,
  Surface,
  UIText
} from '../../ui/primitives';
import { palette, useTheme } from '../../ui/theme';

export interface SetsPageProps {
  state: ItemsState;
  today: string;
  onSaveSet: (set: ItemSet) => void;
  onDeleteSet: (setId: string) => void;
  onSaveItem: (item: Item) => void;
  onAddItems: (items: Item[]) => void;
  onDeleteItem: (itemId: string) => void;
  onToggleItem: (itemId: string, day: string) => void;
  onAiCreate: () => void;
}

/** 清单：把一个目标拆成若干一次性条目（如 12 章的笔记/例题/错题）。 */
export function SetsPage({
  state,
  today,
  onSaveSet,
  onDeleteSet,
  onSaveItem,
  onAddItems,
  onDeleteItem,
  onToggleItem,
  onAiCreate
}: SetsPageProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const deep = feature.custom.deep;
  const [selectedSetId, setSelectedSetId] = useState('');
  const [setSheetOpen, setSetSheetOpen] = useState(false);
  const [editingSet, setEditingSet] = useState<ItemSet | null>(null);
  const [chapterOpen, setChapterOpen] = useState(false);
  const [itemSheetOpen, setItemSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);

  const selectedSet = selectedSetId ? setById(state, selectedSetId) ?? null : null;
  const setItems = useMemo(
    () => (selectedSet ? itemsOfSet(state, selectedSet.id) : []),
    [state, selectedSet]
  );
  const progress = selectedSet
    ? countItemsOfSet(state, selectedSet.id)
    : { done: 0, total: 0 };

  useEffect(() => {
    if (Platform.OS !== 'android' || !selectedSetId) {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelectedSetId('');
      return true;
    });
    return () => subscription.remove();
  }, [selectedSetId]);

  const openCreateSet = (): void => {
    setEditingSet(null);
    setSetSheetOpen(true);
  };

  const openEditSet = (set: ItemSet): void => {
    setEditingSet(set);
    setSetSheetOpen(true);
  };

  const submitSet = (draft: SetDraft): void => {
    if (editingSet) {
      const next: ItemSet = {
        ...editingSet,
        name: draft.name,
        icon: draft.icon
      };
      if (draft.description) {
        next.description = draft.description;
      } else {
        delete next.description;
      }
      onSaveSet(next);
    } else {
      const created = createItemSet({
        name: draft.name,
        icon: draft.icon,
        ...(draft.description ? { description: draft.description } : {})
      });
      onSaveSet(created);
      setSelectedSetId(created.id);
    }
    setSetSheetOpen(false);
    setEditingSet(null);
  };

  const openCreateItem = (): void => {
    setEditingItem(null);
    setItemSheetOpen(true);
  };

  const openEditItem = (item: Item): void => {
    setEditingItem(item);
    setItemSheetOpen(true);
  };

  const submitItem = (draft: ItemDraft): void => {
    if (editingItem) {
      const next: Item = {
        ...editingItem,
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
      onSaveItem(next);
    } else {
      onSaveItem(
        createItem({
          title: draft.title,
          categoryIds: draft.categoryIds,
          ...(draft.setId ? { setId: draft.setId } : {}),
          ...(draft.dueDay ? { dueDay: draft.dueDay } : {}),
          ...(draft.note ? { note: draft.note } : {})
        })
      );
    }
    setItemSheetOpen(false);
    setEditingItem(null);
  };

  const generateChapters = (draft: ChapterDraft): void => {
    if (!selectedSet) {
      return;
    }
    const created = draft.titles.map((title) =>
      createItem({ title, setId: selectedSet.id })
    );
    onAddItems(created);
    setChapterOpen(false);
  };

  const confirmDeleteSet = (): void => {
    if (!selectedSet) {
      return;
    }
    showDialog({
      title: '删除清单',
      message: `「${selectedSet.name}」里的 ${progress.total} 条条目会一并删除，且不可恢复。`,
      confirmText: '删除',
      destructive: true,
      onConfirm: () => {
        onDeleteSet(selectedSet.id);
        setSelectedSetId('');
      }
    });
  };

  if (selectedSet) {
    return (
      <>
        <PageScroll>
          <View style={styles.topRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSelectedSetId('')}
              hitSlop={8}
              style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}
            >
              <UIText variant="bodyStrong" color={palette.brand}>
                ‹ 清单
              </UIText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => openEditSet(selectedSet)}
              hitSlop={8}
              style={({ pressed }) => [pressed && { opacity: 0.6 }]}
            >
              <UIText variant="caption" color={deep} style={{ fontWeight: '700' }}>
                编辑清单
              </UIText>
            </Pressable>
          </View>

          <Surface>
            <View style={styles.setHead}>
              <IconBadge icon={selectedSet.icon} accent={accent} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <UIText variant="h2" numberOfLines={2}>
                  {selectedSet.name}
                </UIText>
                <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
                  {progress.total} 条条目 · 已完成 {progress.done}
                </UIText>
              </View>
              <View style={styles.progressNum}>
                <UIText variant="h2" color={deep}>
                  {progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}
                </UIText>
                <UIText variant="caption" tone="muted">
                  %
                </UIText>
              </View>
            </View>
            {selectedSet.description ? (
              <UIText variant="small" tone="muted" style={{ marginTop: 8, lineHeight: 19 }}>
                {selectedSet.description}
              </UIText>
            ) : null}
            <View style={{ marginTop: 12 }}>
              <ProgressBar
                ratio={progress.total > 0 ? progress.done / progress.total : 0}
                color={progress.total > 0 && progress.done === progress.total ? palette.success : accent}
                height={8}
              />
            </View>
          </Surface>

          <View style={styles.actionRow}>
            <AppButton
              label="＋ 添加条目"
              accent={accent}
              onPress={openCreateItem}
              style={{ flex: 1 }}
            />
            <AppButton
              label="按章节批量生成"
              variant="secondary"
              accent={accent}
              onPress={() => setChapterOpen(true)}
              style={{ flex: 1 }}
            />
          </View>

          <SectionHeader
            title="条目"
            caption={
              setItems.length === 0
                ? '还没有条目，先添加一条或按章节生成'
                : `${progress.done}/${progress.total} 完成 · 点圆圈完成，点标题编辑`
            }
            accent={accent}
            style={{ marginTop: 22 }}
          />

          {setItems.length === 0 ? (
            <Surface tone="soft" style={styles.emptyCard}>
              <IconBadge icon="🧩" accent={accent} size={44} />
              <UIText variant="small" tone="muted" align="center" style={{ marginTop: 10, lineHeight: 19 }}>
                把清单拆成一条条可完成的条目；{'\n'}也可以从条目页把已有条目归入这里。
              </UIText>
            </Surface>
          ) : (
            <Surface padding={0} style={{ overflow: 'hidden' }}>
              {setItems.map((item, index) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  categories={item.categoryIds.flatMap((id) => {
                    const category = categoryById(state, id);
                    return category ? [category] : [];
                  })}
                  onToggle={() => onToggleItem(item.id, today)}
                  onOpen={() => openEditItem(item)}
                  last={index === setItems.length - 1}
                />
              ))}
            </Surface>
          )}

          <Pressable
            accessibilityRole="button"
            onPress={confirmDeleteSet}
            style={({ pressed }) => [styles.deleteRow, pressed && { opacity: 0.6 }]}
          >
            <UIText variant="caption" color={palette.danger} style={{ fontWeight: '700' }}>
              删除这个清单
            </UIText>
          </Pressable>
          <UIText variant="caption" tone="faint" align="center" style={styles.footerHint}>
            删除清单会同时删除其中的条目。
          </UIText>
        </PageScroll>

        <SetSheet
          visible={setSheetOpen}
          set={editingSet}
          onClose={() => {
            setSetSheetOpen(false);
            setEditingSet(null);
          }}
          onSubmit={submitSet}
        />
        <ChapterSheet
          visible={chapterOpen}
          onClose={() => setChapterOpen(false)}
          onGenerate={generateChapters}
        />
        <ItemSheet
          visible={itemSheetOpen}
          item={editingItem}
          categories={state.categories}
          sets={state.sets}
          defaultSetId={selectedSet.id}
          onClose={() => {
            setItemSheetOpen(false);
            setEditingItem(null);
          }}
          onSubmit={submitItem}
          onDelete={(item) => {
            onDeleteItem(item.id);
            setItemSheetOpen(false);
            setEditingItem(null);
          }}
        />
      </>
    );
  }

  return (
    <>
      <PageScroll>
        <SectionHeader
          title="清单"
          caption="把一个目标拆成若干一次性条目"
          actionLabel="＋ 新建"
          onAction={openCreateSet}
          accent={accent}
          style={{ marginTop: 4 }}
        />

        {state.sets.length === 0 ? (
          <Surface tone="soft" style={styles.emptyCard}>
            <IconBadge icon="📚" accent={accent} size={48} />
            <UIText variant="h2" style={{ marginTop: 12 }}>
              还没有清单
            </UIText>
            <UIText variant="small" tone="muted" align="center" style={{ marginTop: 5, lineHeight: 19 }}>
              比如「专业课 12 章复习」：{'\n'}每章拆成笔记、例题、错题三条条目。
            </UIText>
            <AppButton
              label="＋ 新建清单"
              accent={accent}
              onPress={openCreateSet}
              fullWidth
              style={{ marginTop: 14 }}
            />
            <AppButton
              label="✨ AI 帮我拆分"
              variant="ghost"
              accent={accent}
              onPress={onAiCreate}
              fullWidth
              style={{ marginTop: 6 }}
            />
          </Surface>
        ) : (
          <>
            {state.sets.map((set) => {
              const totals = countItemsOfSet(state, set.id);
              return (
                <Pressable
                  key={set.id}
                  accessibilityRole="button"
                  accessibilityLabel={`打开清单 ${set.name}`}
                  onPress={() => setSelectedSetId(set.id)}
                  style={({ pressed }) => [pressed && { opacity: 0.8 }]}
                >
                  <Surface style={styles.setCard}>
                    <View style={styles.setHead}>
                      <IconBadge icon={set.icon} accent={accent} size={40} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <UIText variant="bodyStrong" numberOfLines={1}>
                          {set.name}
                        </UIText>
                        <UIText variant="caption" tone="muted" numberOfLines={1} style={{ marginTop: 2 }}>
                          {totals.total} 条 · 已完成 {totals.done}
                          {set.description ? ` · ${set.description}` : ''}
                        </UIText>
                      </View>
                      <UIText variant="bodyStrong" tone="faint">
                        ›
                      </UIText>
                    </View>
                    <View style={{ marginTop: 10 }}>
                      <ProgressBar
                        ratio={totals.total > 0 ? totals.done / totals.total : 0}
                        color={totals.total > 0 && totals.done === totals.total ? palette.success : accent}
                        height={6}
                      />
                    </View>
                  </Surface>
                </Pressable>
              );
            })}
            <AppButton
              label="✨ AI 帮我拆分清单"
              variant="secondary"
              accent={accent}
              onPress={onAiCreate}
              fullWidth
              style={{ marginTop: 8 }}
            />
          </>
        )}

        <UIText variant="caption" tone="faint" align="center" style={styles.footerHint}>
          清单只是条目的归属，条目仍然在条目页统一查看和筛选。
        </UIText>
      </PageScroll>

      <SetSheet
        visible={setSheetOpen}
        set={editingSet}
        onClose={() => {
          setSetSheetOpen(false);
          setEditingSet(null);
        }}
        onSubmit={submitSet}
      />
    </>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    paddingBottom: 10
  },
  back: { paddingVertical: 4 },
  setCard: { marginBottom: 10 },
  setHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  progressNum: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  emptyCard: { alignItems: 'center', paddingVertical: 28 },
  deleteRow: { alignSelf: 'center', marginTop: 22, paddingVertical: 6 },
  footerHint: { marginTop: 10, marginBottom: 4, lineHeight: 17 }
});
