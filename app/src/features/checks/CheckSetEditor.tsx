import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  CHECK_ICON_CHOICES,
  CHECK_SET_ICON_CHOICES,
  CHECK_SET_NAME_MAX,
  CHECK_TITLE_MAX,
  createCheck,
  createCheckSet,
  type Check,
  type CheckSet,
  type CheckUnits
} from '../../model/checkUnit';
import { showDialog } from '../../components/AppDialog';
import { CategoryChips, FieldLabel, IconChoiceGrid } from './checkUi';
import {
  AppButton,
  IconBadge,
  PageScroll,
  SectionHeader,
  Surface,
  UIText
} from '../../ui/primitives';
import { palette, radius, space, useTheme } from '../../ui/theme';

export interface CheckSetEditorProps {
  units: CheckUnits;
  /** null = 新建 */
  editing: CheckSet | null;
  defaultCategoryId?: string;
  onSave: (set: CheckSet) => void;
  onCancel: () => void;
  onDelete?: (set: CheckSet) => void;
}

/** 新建 / 编辑 check 集：名称、图标、分类、check 条目。 */
export function CheckSetEditor({
  units,
  editing,
  defaultCategoryId,
  onSave,
  onCancel,
  onDelete
}: CheckSetEditorProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const deep = feature.custom.deep;
  const [name, setName] = useState(editing?.name ?? '');
  const [icon, setIcon] = useState(editing?.icon ?? CHECK_SET_ICON_CHOICES[0] ?? '📋');
  const [categoryId, setCategoryId] = useState(
    editing?.categoryId ?? defaultCategoryId ?? units.categories[0]?.id ?? ''
  );
  const [checks, setChecks] = useState<Check[]>(editing ? editing.checks : []);
  const [draftTitle, setDraftTitle] = useState('');
  const [error, setError] = useState('');

  const addCheck = (): void => {
    const title = draftTitle.trim().slice(0, CHECK_TITLE_MAX);
    if (!title) {
      return;
    }
    if (checks.some((check) => check.title === title)) {
      setError('这个 check 已经存在了');
      return;
    }
    setChecks((prev) => [...prev, createCheck(title, '✅')]);
    setDraftTitle('');
    setError('');
  };

  const renameCheck = (checkId: string, title: string): void => {
    setChecks((prev) =>
      prev.map((check) =>
        check.id === checkId ? { ...check, title: title.slice(0, CHECK_TITLE_MAX) } : check
      )
    );
  };

  const cycleCheckIcon = (checkId: string): void => {
    setChecks((prev) =>
      prev.map((check) => {
        if (check.id !== checkId) {
          return check;
        }
        const currentIndex = CHECK_ICON_CHOICES.indexOf(check.icon ?? '✅');
        const nextIcon =
          CHECK_ICON_CHOICES[(currentIndex + 1) % CHECK_ICON_CHOICES.length] ?? '✅';
        return { ...check, icon: nextIcon };
      })
    );
  };

  const removeCheck = (checkId: string): void => {
    setChecks((prev) => prev.filter((check) => check.id !== checkId));
  };

  const save = (): void => {
    const nextName = name.trim().slice(0, CHECK_SET_NAME_MAX);
    if (!nextName) {
      setError('先给 check 集起个名字');
      return;
    }
    const cleaned = checks
      .map((check) => ({ ...check, title: check.title.trim().slice(0, CHECK_TITLE_MAX) }))
      .filter((check) => check.title);
    if (cleaned.length === 0) {
      setError('至少添加一条 check');
      return;
    }
    if (!categoryId) {
      setError('先选择一个分类');
      return;
    }
    if (editing) {
      onSave({ ...editing, name: nextName, icon, categoryId, checks: cleaned });
    } else {
      onSave(createCheckSet({ name: nextName, icon, categoryId, checks: cleaned }));
    }
  };

  const confirmDelete = (): void => {
    if (!editing || !onDelete) {
      return;
    }
    showDialog({
      title: '删除 check 集',
      message: `「${editing.name}」里的 check 与打卡记录会一起删除。`,
      confirmText: '删除',
      destructive: true,
      onConfirm: () => onDelete(editing)
    });
  };

  return (
    <PageScroll>
      <View style={styles.topRow}>
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          hitSlop={8}
          style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}
        >
          <UIText variant="bodyStrong" color={deep}>
            ‹ 返回
          </UIText>
        </Pressable>
        <UIText variant="title" style={{ flex: 1, textAlign: 'center' }}>
          {editing ? '编辑 check 集' : '新建 check 集'}
        </UIText>
        <View style={{ width: 46 }} />
      </View>

      <Surface>
        <FieldLabel label="名称" hint={`${CHECK_SET_NAME_MAX} 字以内`} />
        <TextInput
          value={name}
          onChangeText={(next) => {
            setName(next);
            setError('');
          }}
          placeholder="如：早晨流程"
          placeholderTextColor={palette.faint}
          maxLength={CHECK_SET_NAME_MAX}
          style={styles.input}
          autoFocus={!editing}
        />

        <View style={styles.field}>
          <FieldLabel label="图标" />
          <IconChoiceGrid
            icons={CHECK_SET_ICON_CHOICES}
            value={icon}
            onChange={setIcon}
            accent={accent}
          />
        </View>

        <View style={styles.field}>
          <FieldLabel label="分类" hint="只用于分组" />
          <CategoryChips
            categories={units.categories}
            value={categoryId}
            onChange={setCategoryId}
            accent={accent}
          />
        </View>
      </Surface>

      <SectionHeader
        title="check 条目"
        caption={`${checks.length} 条 · check 是最小单位，只记「做了 / 没做」`}
        accent={accent}
        style={{ marginTop: 22 }}
      />

      <Surface padding={0} style={{ overflow: 'hidden' }}>
        {checks.map((check, index) => (
          <View
            key={check.id}
            style={[styles.checkRow, index < checks.length - 1 && styles.rowBorder]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`更换 ${check.title} 的图标`}
              onPress={() => cycleCheckIcon(check.id)}
              hitSlop={4}
            >
              <IconBadge icon={check.icon || '✅'} accent={accent} size={30} />
            </Pressable>
            <TextInput
              value={check.title}
              onChangeText={(title) => renameCheck(check.id, title)}
              maxLength={CHECK_TITLE_MAX}
              style={styles.checkInput}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`删除 ${check.title}`}
              onPress={() => removeCheck(check.id)}
              hitSlop={8}
              style={({ pressed }) => [styles.removeButton, pressed && { opacity: 0.55 }]}
            >
              <UIText variant="bodyStrong" tone="faint">
                ✕
              </UIText>
            </Pressable>
          </View>
        ))}

        <View style={[styles.addRow, checks.length > 0 && styles.addRowTop]}>
          <TextInput
            value={draftTitle}
            onChangeText={(next) => {
              setDraftTitle(next);
              if (error) {
                setError('');
              }
            }}
            onSubmitEditing={addCheck}
            placeholder="添加一条 check，回车继续"
            placeholderTextColor={palette.faint}
            maxLength={CHECK_TITLE_MAX}
            returnKeyType="done"
            style={styles.input}
          />
          <AppButton label="添加" size="sm" accent={accent} onPress={addCheck} />
        </View>
      </Surface>

      <UIText variant="caption" tone="faint" style={styles.tip}>
        点左侧图标可以换 emoji；重命名会保留这条 check 的历史打卡。
      </UIText>

      {error ? (
        <UIText variant="small" color={palette.danger} style={{ marginTop: 10 }}>
          {error}
        </UIText>
      ) : null}

      <AppButton
        label={editing ? '保存修改' : '创建 check 集'}
        accent={accent}
        fullWidth
        onPress={save}
        style={{ marginTop: 16 }}
      />
      {editing && onDelete ? (
        <AppButton
          label="删除这个 check 集"
          variant="ghost"
          accent={palette.danger}
          fullWidth
          onPress={confirmDelete}
          style={{ marginTop: 6 }}
        />
      ) : null}
      <View style={{ height: space.lg }} />
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingBottom: 12
  },
  back: { width: 46, paddingVertical: 4 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink
  },
  field: { marginTop: 16 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line },
  checkInput: {
    flex: 1,
    fontSize: 14,
    color: palette.ink,
    paddingVertical: 6,
    paddingHorizontal: 2
  },
  removeButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 12 },
  addRowTop: { borderTopWidth: 1, borderTopColor: palette.line },
  tip: { marginTop: 10, lineHeight: 17 }
});
