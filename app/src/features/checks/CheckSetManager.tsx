import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import {
  CATEGORY_ICON_CHOICES,
  CATEGORY_NAME_MAX,
  setDayTotals,
  setsOfCategory,
  type CheckCategory,
  type CheckLogs,
  type CheckSet,
  type CheckUnits
} from '../../model/checkUnit';
import { showDialog } from '../../components/AppDialog';
import { FieldLabel, IconChoiceGrid } from './checkUi';
import {
  AppButton,
  IconBadge,
  Segmented,
  Sheet,
  Surface,
  UIText
} from '../../ui/primitives';
import { palette, radius, shadow, space, useTheme } from '../../ui/theme';

export interface CheckSetManagerProps {
  units: CheckUnits;
  logs: CheckLogs;
  today: string;
  onToggleSet: (setId: string, enabled: boolean) => void;
  onEditSet: (setId: string) => void;
  onCreateSet: () => void;
  onAiCreate: () => void;
  onDeleteSet: (setId: string) => void;
  onCreateCategory: (name: string, icon: string) => void;
  onUpdateCategory: (category: CheckCategory) => void;
  onDeleteCategory: (categoryId: string) => void;
  onClose: () => void;
}

interface CategoryDraft {
  id: string;
  name: string;
  icon: string;
}

/** 管理：check 集（清单）与 check 集分类。只有开关、编辑、新建，不再有一级/二级。 */
export function CheckSetManager({
  units,
  logs,
  today,
  onToggleSet,
  onEditSet,
  onCreateSet,
  onAiCreate,
  onDeleteSet,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  onClose
}: CheckSetManagerProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const deep = feature.custom.deep;
  const [view, setView] = useState<'sets' | 'categories'>('sets');
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft | null>(null);

  const groups = units.categories.map((category) => ({
    category,
    sets: setsOfCategory(units, category.id)
  }));
  const hasSets = units.sets.length > 0;

  const confirmDeleteSet = (set: CheckSet): void => {
    showDialog({
      title: '删除 check 集',
      message: `「${set.name}」里的 ${set.checks.length} 条 check 与打卡记录会一起删除。`,
      confirmText: '删除',
      destructive: true,
      onConfirm: () => onDeleteSet(set.id)
    });
  };

  const openCategorySheet = (category?: CheckCategory): void => {
    setCategoryDraft(
      category
        ? { id: category.id, name: category.name, icon: category.icon }
        : { id: '', name: '', icon: '🗂' }
    );
  };

  const closeCategorySheet = (): void => setCategoryDraft(null);

  const saveCategory = (): void => {
    if (!categoryDraft) {
      return;
    }
    const name = categoryDraft.name.trim();
    if (!name) {
      return;
    }
    if (categoryDraft.id) {
      const source = units.categories.find((category) => category.id === categoryDraft.id);
      if (source) {
        onUpdateCategory({
          ...source,
          name: name.slice(0, CATEGORY_NAME_MAX),
          icon: categoryDraft.icon
        });
      }
    } else {
      onCreateCategory(name.slice(0, CATEGORY_NAME_MAX), categoryDraft.icon);
    }
    closeCategorySheet();
  };

  const confirmDeleteCategory = (category: CheckCategory): void => {
    const count = setsOfCategory(units, category.id).length;
    showDialog({
      title: '删除分类',
      message:
        count > 0
          ? `「${category.name}」下有 ${count} 个 check 集；删除分类后它们会移到第一个分类。`
          : `删除分类「${category.name}」？`,
      confirmText: '删除',
      destructive: true,
      onConfirm: () => {
        onDeleteCategory(category.id);
        closeCategorySheet();
      }
    });
  };

  return (
    <View style={styles.overlay}>
      <Pressable accessibilityRole="button" onPress={onClose} style={styles.backdrop} />
      <Surface style={styles.sheet} padding={0} radiusValue={radius.xl}>
        <View style={styles.header}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <UIText variant="h2">管理</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
              check 集就是一个 check 条目集合；分类只负责分组
            </UIText>
          </View>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8} style={styles.close}>
            <UIText variant="bodyStrong" tone="muted">
              ✕
            </UIText>
          </Pressable>
        </View>

        <View style={styles.segmentWrap}>
          <Segmented
            options={[
              { key: 'sets', label: `check 集（${units.sets.length}）` },
              { key: 'categories', label: `分类（${units.categories.length}）` }
            ]}
            value={view}
            onChange={setView}
            accent={accent}
            compact
          />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.body}
          style={{ flexShrink: 1 }}
        >
          {view === 'sets' ? (
            hasSets ? (
              groups.map((group) => (
                <View key={group.category.id} style={styles.group}>
                  <View style={styles.groupHead}>
                    <UIText variant="caption" color={accent} style={styles.groupName}>
                      {group.category.icon} {group.category.name}
                    </UIText>
                    <UIText variant="caption" tone="faint">
                      {group.sets.length} 个 check 集
                    </UIText>
                  </View>
                  {group.sets.length === 0 ? (
                    <UIText variant="caption" tone="faint" style={styles.groupEmpty}>
                      这个分类还没有 check 集
                    </UIText>
                  ) : (
                    <Surface padding={0} style={{ overflow: 'hidden' }}>
                      {group.sets.map((set, index) => {
                        const enabled = set.enabled !== false;
                        const totals = setDayTotals(set, logs, today);
                        return (
                          <View
                            key={set.id}
                            style={[
                              styles.setRow,
                              index < group.sets.length - 1 && styles.rowBorder,
                              !enabled && { opacity: 0.6 }
                            ]}
                          >
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => onEditSet(set.id)}
                              style={({ pressed }) => [styles.setMain, pressed && { opacity: 0.7 }]}
                            >
                              <IconBadge
                                icon={set.icon}
                                accent={enabled ? accent : palette.muted}
                                size={32}
                              />
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <UIText variant="bodyStrong" numberOfLines={1}>
                                  {set.name}
                                </UIText>
                                <UIText variant="caption" tone="muted" numberOfLines={1}>
                                  {set.checks.length} 条 check · 今日 {totals.done}/{totals.total}
                                </UIText>
                              </View>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => onEditSet(set.id)}
                              hitSlop={6}
                              style={styles.smallAction}
                            >
                              <UIText variant="caption" color={deep} style={{ fontWeight: '700' }}>
                                编辑
                              </UIText>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => confirmDeleteSet(set)}
                              hitSlop={6}
                              style={styles.smallAction}
                            >
                              <UIText variant="caption" color={palette.danger} style={{ fontWeight: '700' }}>
                                删除
                              </UIText>
                            </Pressable>
                            <Switch
                              value={enabled}
                              onValueChange={(next) => onToggleSet(set.id, next)}
                              trackColor={{ false: palette.line, true: `${accent}66` }}
                              thumbColor={enabled ? accent : palette.faint}
                            />
                          </View>
                        );
                      })}
                    </Surface>
                  )}
                </View>
              ))
            ) : (
              <Surface tone="soft" style={styles.emptyCard}>
                <UIText variant="bodyStrong">还没有 check 集</UIText>
                <UIText variant="caption" tone="muted" align="center" style={{ marginTop: 5, lineHeight: 18 }}>
                  新建一个 check 集，把每天要做的事写成一条条 check。
                </UIText>
              </Surface>
            )
          ) : (
            <>
              {units.categories.map((category) => {
                const sets = setsOfCategory(units, category.id);
                const checkCount = sets.reduce((sum, set) => sum + set.checks.length, 0);
                return (
                  <Surface key={category.id} padding={0} style={styles.categoryCard}>
                    <View style={styles.categoryRow}>
                      <IconBadge icon={category.icon} accent={accent} size={32} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <UIText variant="bodyStrong" numberOfLines={1}>
                          {category.name}
                        </UIText>
                        <UIText variant="caption" tone="muted">
                          {sets.length} 个 check 集 · {checkCount} 条 check
                        </UIText>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => openCategorySheet(category)}
                        style={styles.smallAction}
                      >
                        <UIText variant="caption" color={deep} style={{ fontWeight: '700' }}>
                          编辑
                        </UIText>
                      </Pressable>
                    </View>
                  </Surface>
                );
              })}
              <UIText variant="caption" tone="faint" align="center" style={styles.categoryHint}>
                分类只影响今日与日历里的分组顺序，不影响 check 本身。
              </UIText>
            </>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {view === 'sets' ? (
            <>
              <AppButton label="＋ 新建 check 集" accent={accent} fullWidth onPress={onCreateSet} />
              <AppButton
                label="✨ AI 帮我生成 check 集"
                variant="secondary"
                accent={accent}
                fullWidth
                onPress={onAiCreate}
                style={{ marginTop: 8 }}
              />
            </>
          ) : (
            <AppButton
              label="＋ 新建分类"
              accent={accent}
              fullWidth
              onPress={() => openCategorySheet()}
            />
          )}
        </View>
      </Surface>

      <Sheet
        visible={categoryDraft !== null}
        onClose={closeCategorySheet}
        title={categoryDraft?.id ? '编辑分类' : '新建分类'}
        footer={
          <AppButton
            label="保存分类"
            accent={accent}
            fullWidth
            disabled={!categoryDraft?.name.trim()}
            onPress={saveCategory}
          />
        }
      >
        {categoryDraft ? (
          <>
            <FieldLabel label="分类名称" hint={`${CATEGORY_NAME_MAX} 字以内`} />
            <TextInput
              value={categoryDraft.name}
              onChangeText={(name) => setCategoryDraft({ ...categoryDraft, name })}
              placeholder="如：日常 / 学习 / 健康"
              placeholderTextColor={palette.faint}
              maxLength={CATEGORY_NAME_MAX}
              style={styles.input}
            />
            <View style={{ marginTop: 16 }}>
              <FieldLabel label="图标" />
              <IconChoiceGrid
                icons={CATEGORY_ICON_CHOICES}
                value={categoryDraft.icon}
                onChange={(icon) => setCategoryDraft({ ...categoryDraft, icon })}
                accent={accent}
              />
            </View>
            {categoryDraft.id ? (
              units.categories.length > 1 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    const category = units.categories.find((item) => item.id === categoryDraft.id);
                    if (category) {
                      confirmDeleteCategory(category);
                    }
                  }}
                  style={({ pressed }) => [styles.deleteRow, pressed && { opacity: 0.6 }]}
                >
                  <UIText variant="small" color={palette.danger} style={{ fontWeight: '700' }}>
                    删除这个分类
                  </UIText>
                </Pressable>
              ) : (
                <UIText variant="caption" tone="faint" align="center" style={{ marginTop: 16 }}>
                  至少保留一个分类
                </UIText>
              )
            ) : null}
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(22, 32, 28, 0.28)' },
  sheet: {
    maxHeight: '90%',
    marginHorizontal: 10,
    marginBottom: 10,
    overflow: 'hidden',
    ...shadow.float
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: space.xl,
    paddingTop: 18,
    paddingBottom: 10
  },
  close: { padding: 4 },
  segmentWrap: { paddingHorizontal: space.xl, paddingBottom: 12 },
  body: { paddingHorizontal: space.xl, paddingBottom: 14, gap: 12 },
  group: { gap: 7 },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  groupName: { fontWeight: '800' },
  groupEmpty: { paddingLeft: 2 },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: palette.surface
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line },
  setMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  smallAction: { paddingHorizontal: 4, paddingVertical: 6 },
  emptyCard: { alignItems: 'center', paddingVertical: 26 },
  categoryCard: { overflow: 'hidden' },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11
  },
  categoryHint: { marginTop: 2, lineHeight: 17 },
  footer: {
    paddingHorizontal: space.xl,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: palette.line,
    backgroundColor: palette.surface
  },
  input: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink
  },
  deleteRow: { alignSelf: 'center', paddingVertical: 14, marginTop: 6 }
});
