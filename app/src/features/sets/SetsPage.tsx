import React, { useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  categoryById,
  countItemsOfSet,
  createItem,
  createItemSet,
  groupItemsBySection,
  isSetActive,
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
import { ExportMarkdownSheet } from './ExportMarkdownSheet';
import {
  ImportMarkdownSheet,
  type ImportMarkdownInput
} from './ImportMarkdownSheet';
import { SetSheet, type SetDraft } from './SetSheet';
import {
  AppButton,
  IconBadge,
  PageScroll,
  Pill,
  ProgressBar,
  SectionHeader,
  Surface,
  UIText
} from '../../ui/primitives';
import { palette, useTheme } from '../../ui/theme';

export interface SetsPageProps {
  state: ItemsState;
  today: string;
  showEnded: boolean;
  onSaveSet: (set: ItemSet) => void;
  onDeleteSet: (setId: string) => void;
  onSaveItem: (item: Item) => void;
  onAddItems: (items: Item[]) => void;
  onDeleteItem: (itemId: string) => void;
  onToggleItem: (itemId: string, day: string) => void;
  onAiCreate: () => void;
}

function formatDayShort(day: string): string {
  const [, month, date] = day.split('-');
  return `${Number(month)}月${Number(date)}日`;
}

/** 清单：把一个目标拆成若干一次性条目（如 12 章的笔记/例题/错题）。 */
export function SetsPage({
  state,
  today,
  showEnded,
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
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const selectedSet = selectedSetId ? setById(state, selectedSetId) ?? null : null;
  const setItems = useMemo(
    () => (selectedSet ? itemsOfSet(state, selectedSet.id) : []),
    [state, selectedSet]
  );
  const progress = selectedSet
    ? countItemsOfSet(state, selectedSet.id)
    : { done: 0, total: 0 };
  const selectedCategory = selectedSet?.categoryId
    ? categoryById(state, selectedSet.categoryId)
    : undefined;
  const selectedActive = selectedSet ? isSetActive(selectedSet, today) : true;
  const activeSets = state.sets.filter((set) => isSetActive(set, today));
  const expiredSets = state.sets.filter((set) => !isSetActive(set, today));

  const renderSetCard = (set: ItemSet, expired: boolean): React.JSX.Element => {
    const totals = countItemsOfSet(state, set.id);
    const category = set.categoryId ? categoryById(state, set.categoryId) : undefined;
    const meta = [
      category ? `${category.icon} ${category.name}` : '',
      set.deadline
        ? `${expired ? '已结束' : '截止'} ${formatDayShort(set.deadline)}`
        : ''
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <Pressable
        key={set.id}
        accessibilityRole="button"
        accessibilityLabel={`打开清单 ${set.name}`}
        onPress={() => setSelectedSetId(set.id)}
        style={({ pressed }) => [pressed && { opacity: 0.8 }]}
      >
        <Surface style={[styles.setCard, expired && { opacity: 0.62 }]}>
          <View style={styles.setHead}>
            <IconBadge
              icon={set.icon}
              accent={expired ? palette.muted : accent}
              size={40}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <UIText variant="bodyStrong" numberOfLines={1}>
                {set.name}
              </UIText>
              <UIText variant="caption" tone="muted" numberOfLines={1} style={{ marginTop: 2 }}>
                {totals.total} 条 · 已完成 {totals.done}
                {set.description ? ` · ${set.description}` : ''}
              </UIText>
              {meta ? (
                <UIText
                  variant="caption"
                  color={expired ? palette.danger : palette.muted}
                  numberOfLines={1}
                  style={{ marginTop: 1 }}
                >
                  {meta}
                </UIText>
              ) : null}
            </View>
            <UIText variant="bodyStrong" tone="faint">
              ›
            </UIText>
          </View>
          <View style={{ marginTop: 10 }}>
            <ProgressBar
              ratio={totals.total > 0 ? totals.done / totals.total : 0}
              color={
                expired
                  ? palette.faint
                  : totals.total > 0 && totals.done === totals.total
                    ? palette.success
                    : accent
              }
              height={6}
            />
          </View>
        </Surface>
      </Pressable>
    );
  };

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
      if (draft.categoryId) {
        next.categoryId = draft.categoryId;
      } else {
        delete next.categoryId;
      }
      if (draft.deadline) {
        next.deadline = draft.deadline;
      } else {
        delete next.deadline;
      }
      onSaveSet(next);
    } else {
      const created = createItemSet({
        name: draft.name,
        icon: draft.icon,
        ...(draft.description ? { description: draft.description } : {}),
        ...(draft.categoryId ? { categoryId: draft.categoryId } : {}),
        ...(draft.deadline ? { deadline: draft.deadline } : {})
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
    const sharedCategoryId = selectedSet?.categoryId;
    const mergedCategoryIds = sharedCategoryId
      ? [...new Set([...draft.categoryIds, sharedCategoryId])]
      : draft.categoryIds;
    if (editingItem) {
      const next: Item = {
        ...editingItem,
        title: draft.title,
        categoryIds: mergedCategoryIds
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
      onSaveItem(next);
    } else {
      onSaveItem(
        createItem({
          title: draft.title,
          categoryIds: mergedCategoryIds,
          ...(draft.scheduleDays.length > 0
            ? { scheduleDays: draft.scheduleDays, slot: draft.slot }
            : {}),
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
    const created = draft.titles.map((title, index) => {
      const day = draft.scheduleDays[index] ?? '';
      return createItem({
        title,
        setId: selectedSet.id,
        categoryIds: selectedSet.categoryId ? [selectedSet.categoryId] : [],
        ...(day ? { scheduleDays: [day], slot: draft.slot } : {})
      });
    });
    onAddItems(created);
    setChapterOpen(false);
  };

  const importMarkdown = (input: ImportMarkdownInput): void => {
    const set = createItemSet({
      name: input.name,
      icon: '📄',
      ...(input.categoryIds[0] ? { categoryId: input.categoryIds[0] } : {})
    });
    const created = input.items.map((parsed) =>
      createItem({
        title: parsed.title,
        setId: set.id,
        sectionPath: parsed.sectionPath,
        categoryIds: input.categoryIds,
        ...(parsed.done ? { doneDay: today } : {}),
        ...(parsed.note ? { note: parsed.note } : {})
      })
    );
    onSaveSet(set);
    onAddItems(created);
    setSelectedSetId(set.id);
    setImportOpen(false);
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
            <View style={styles.topActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setExportOpen(true)}
                hitSlop={8}
                style={({ pressed }) => [pressed && { opacity: 0.6 }]}
              >
                <UIText variant="caption" color={deep} style={{ fontWeight: '700' }}>
                  导出 Markdown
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
                {selectedCategory || selectedSet.deadline ? (
                  <View style={styles.metaRow}>
                    {selectedCategory ? (
                      <Pill
                        label={`${selectedCategory.icon} ${selectedCategory.name}`}
                        accent={accent}
                      />
                    ) : null}
                    {selectedSet.deadline ? (
                      <Pill
                        label={`${selectedActive ? '截止' : '已结束'} ${formatDayShort(selectedSet.deadline)}`}
                        accent={selectedActive ? accent : palette.danger}
                        tone="outline"
                      />
                    ) : null}
                  </View>
                ) : null}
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
            groupItemsBySection(setItems).map((group) => (
              <View key={group.key || 'ungrouped'}>
                {group.title ? (
                  <UIText variant="caption" color={accent} style={styles.sectionTitle}>
                    {group.title}
                  </UIText>
                ) : null}
                <Surface padding={0} style={{ overflow: 'hidden' }}>
                  {group.items.map((item, index) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      categories={item.categoryIds.flatMap((id) => {
                        const category = categoryById(state, id);
                        return category ? [category] : [];
                      })}
                      onToggle={() => onToggleItem(item.id, today)}
                      onOpen={() => openEditItem(item)}
                      last={index === group.items.length - 1}
                    />
                  ))}
                </Surface>
              </View>
            ))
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
          categories={state.categories}
          onClose={() => {
            setSetSheetOpen(false);
            setEditingSet(null);
          }}
          onSubmit={submitSet}
        />
        <ChapterSheet
          visible={chapterOpen}
          today={today}
          onClose={() => setChapterOpen(false)}
          onGenerate={generateChapters}
        />
        <ItemSheet
          visible={itemSheetOpen}
          item={editingItem}
          categories={state.categories}
          sets={state.sets}
          defaultSetId={selectedSet.id}
          {...(selectedSet.categoryId ? { defaultCategoryId: selectedSet.categoryId } : {})}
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
        <ExportMarkdownSheet
          visible={exportOpen}
          name={selectedSet.name}
          items={setItems}
          onClose={() => setExportOpen(false)}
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
              label="导入 Markdown"
              variant="secondary"
              accent={accent}
              onPress={() => setImportOpen(true)}
              fullWidth
              style={{ marginTop: 6 }}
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
            {activeSets.map((set) => renderSetCard(set, false))}
            {activeSets.length === 0 ? (
              <Surface tone="soft" style={styles.emptyCard}>
                <UIText variant="body" tone="muted">
                  没有进行中的清单。
                </UIText>
                <AppButton
                  label="＋ 新建清单"
                  accent={accent}
                  size="sm"
                  onPress={openCreateSet}
                  style={{ marginTop: 10 }}
                />
              </Surface>
            ) : null}
            {showEnded && expiredSets.length > 0 ? (
              <>
                <SectionHeader
                  title="已结束"
                  caption="完成时间已过；这些条目不再进入条目与日历"
                  accent={palette.muted}
                  style={{ marginTop: 18 }}
                />
                {expiredSets.map((set) => renderSetCard(set, true))}
              </>
            ) : null}
            <View style={styles.actionRow}>
              <AppButton
                label="导入 Markdown"
                variant="secondary"
                accent={accent}
                onPress={() => setImportOpen(true)}
                style={{ flex: 1 }}
              />
              <AppButton
                label="✨ AI 帮我拆分"
                variant="secondary"
                accent={accent}
                onPress={onAiCreate}
                style={{ flex: 1 }}
              />
            </View>
          </>
        )}

        <UIText variant="caption" tone="faint" align="center" style={styles.footerHint}>
          清单只是条目的归属，条目仍然在条目页统一查看和筛选。
        </UIText>
      </PageScroll>

      <SetSheet
        visible={setSheetOpen}
        set={editingSet}
        categories={state.categories}
        onClose={() => {
          setSetSheetOpen(false);
          setEditingSet(null);
        }}
        onSubmit={submitSet}
      />
      <ImportMarkdownSheet
        visible={importOpen}
        categories={state.categories}
        onClose={() => setImportOpen(false)}
        onImport={importMarkdown}
        onAiCreate={() => {
          setImportOpen(false);
          onAiCreate();
        }}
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
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  sectionTitle: { fontWeight: '800', marginTop: 14, marginBottom: 6 },
  setCard: { marginBottom: 10 },
  setHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  progressNum: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  emptyCard: { alignItems: 'center', paddingVertical: 28 },
  deleteRow: { alignSelf: 'center', marginTop: 22, paddingVertical: 6 },
  footerHint: { marginTop: 10, marginBottom: 4, lineHeight: 17 }
});
