import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import {
  CATEGORY_ICON_CHOICES,
  CATEGORY_NAME_MAX,
  createItemCategory,
  type ItemCategory
} from '../../model/item';
import { showDialog } from '../../components/AppDialog';
import { FieldLabel, IconChoiceGrid } from '../items/itemUi';
import { AppButton, IconBadge, Sheet, Surface, UIText } from '../../ui/primitives';
import { palette, radius, shadow, space, useTheme } from '../../ui/theme';

export interface CategoryManagerProps {
  categories: ItemCategory[];
  counts: Record<string, number>;
  onSave: (category: ItemCategory) => void;
  onDelete: (categoryId: string) => void;
  onClose: () => void;
}

/** 类别管理：条目可多选类别，顶部筛选按这里的数据生成。 */
export function CategoryManager({
  categories,
  counts,
  onSave,
  onDelete,
  onClose
}: CategoryManagerProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const [draft, setDraft] = useState<ItemCategory | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🗂');
  const [error, setError] = useState('');

  const openEditor = (category?: ItemCategory): void => {
    setDraft(category ?? null);
    setName(category?.name ?? '');
    setIcon(category?.icon ?? '🗂');
    setError('');
    setEditorOpen(true);
  };

  const closeEditor = (): void => {
    setDraft(null);
    setEditorOpen(false);
    setError('');
  };

  const submit = (): void => {
    const nextName = name.trim();
    if (!nextName) {
      setError('先给类别起个名字');
      return;
    }
    if (draft) {
      onSave({ ...draft, name: nextName.slice(0, CATEGORY_NAME_MAX), icon });
    } else {
      onSave(createItemCategory(nextName, icon));
    }
    closeEditor();
  };

  const confirmDelete = (category: ItemCategory): void => {
    showDialog({
      title: '删除类别',
      message: `删除「${category.name}」后，条目上的这个类别会被移除，条目本身保留。`,
      confirmText: '删除',
      destructive: true,
      onConfirm: () => {
        onDelete(category.id);
        closeEditor();
      }
    });
  };

  return (
    <View style={styles.overlay}>
      <Pressable accessibilityRole="button" onPress={onClose} style={styles.backdrop} />
      <Surface style={styles.sheet} padding={0} radiusValue={radius.xl}>
        <View style={styles.header}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <UIText variant="h2">类别</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
              条目可以多选类别；条目页顶部按类别筛选
            </UIText>
          </View>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8} style={styles.close}>
            <UIText variant="bodyStrong" tone="muted">
              ✕
            </UIText>
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.body}
          style={{ flexShrink: 1 }}
        >
          {categories.length === 0 ? (
            <Surface tone="soft" style={styles.emptyCard}>
              <UIText variant="body" tone="muted">
                还没有类别，新建后条目就可以多选类别。
              </UIText>
            </Surface>
          ) : (
            <Surface padding={0} style={{ overflow: 'hidden' }}>
              {categories.map((category, index) => (
                <View
                  key={category.id}
                  style={[styles.row, index < categories.length - 1 && styles.rowBorder]}
                >
                  <IconBadge icon={category.icon} accent={accent} size={32} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <UIText variant="bodyStrong" numberOfLines={1}>
                      {category.name}
                    </UIText>
                    <UIText variant="caption" tone="muted">
                      {counts[category.id] ?? 0} 条条目
                    </UIText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => openEditor(category)}
                    style={({ pressed }) => [styles.editButton, pressed && { opacity: 0.6 }]}
                  >
                    <UIText variant="caption" color={accent} style={{ fontWeight: '700' }}>
                      编辑
                    </UIText>
                  </Pressable>
                </View>
              ))}
            </Surface>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <AppButton label="＋ 新建类别" accent={accent} fullWidth onPress={() => openEditor()} />
        </View>
      </Surface>

      <Sheet
        visible={editorOpen}
        onClose={closeEditor}
        title={draft ? '编辑类别' : '新建类别'}
        footer={<AppButton label="保存类别" accent={accent} fullWidth onPress={submit} />}
      >
        <FieldLabel label="名称" hint={`${CATEGORY_NAME_MAX} 字以内`} />
        <TextInput
          value={name}
          onChangeText={(next) => {
            setName(next);
            setError('');
          }}
          placeholder="如：学习 / 工作"
          placeholderTextColor={palette.faint}
          maxLength={CATEGORY_NAME_MAX}
          style={styles.input}
        />
        <View style={{ marginTop: 16 }}>
          <FieldLabel label="图标" />
          <IconChoiceGrid
            icons={CATEGORY_ICON_CHOICES}
            value={icon}
            onChange={setIcon}
          />
        </View>
        {error ? (
          <UIText variant="caption" color={palette.danger} style={{ marginTop: 10 }}>
            {error}
          </UIText>
        ) : null}
        {draft ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => confirmDelete(draft)}
            style={({ pressed }) => [styles.deleteRow, pressed && { opacity: 0.6 }]}
          >
            <UIText variant="caption" color={palette.danger} style={{ fontWeight: '700' }}>
              删除这个类别
            </UIText>
          </Pressable>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(22, 32, 28, 0.28)' },
  sheet: {
    maxHeight: '86%',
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
  body: { paddingHorizontal: space.xl, paddingBottom: 12 },
  emptyCard: { alignItems: 'center', paddingVertical: 22 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: palette.surface
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line },
  editButton: { paddingHorizontal: 4, paddingVertical: 6 },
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
  deleteRow: { alignSelf: 'center', paddingVertical: 14 }
});
