import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  SET_ICON_CHOICES,
  SET_NAME_MAX,
  type ItemCategory,
  type ItemSet
} from '../../model/item';
import { DateField } from '../../ui/DateField';
import { AppButton, Sheet, UIText } from '../../ui/primitives';
import { palette, radius } from '../../ui/theme';
import { CategorySinglePicker, FieldLabel, IconChoiceGrid } from '../items/itemUi';

export interface SetDraft {
  name: string;
  icon: string;
  description: string;
  categoryId: string;
  deadline: string;
}

export function SetSheet({
  visible,
  set,
  categories,
  onClose,
  onSubmit
}: {
  visible: boolean;
  set: ItemSet | null;
  categories: readonly ItemCategory[];
  onClose: () => void;
  onSubmit: (draft: SetDraft) => void;
}): React.JSX.Element {
  const editing = set !== null;
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('📚');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [deadline, setDeadline] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) {
      return;
    }
    setName(set?.name ?? '');
    setIcon(set?.icon ?? '📚');
    setDescription(set?.description ?? '');
    setCategoryId(set?.categoryId ?? '');
    setDeadline(set?.deadline ?? '');
    setError('');
  }, [visible, set]);

  const submit = (): void => {
    const nextName = name.trim();
    if (!nextName) {
      setError('先给清单起个名字');
      return;
    }
    onSubmit({
      name: nextName.slice(0, SET_NAME_MAX),
      icon,
      description: description.trim().slice(0, 80),
      categoryId,
      deadline
    });
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={editing ? '编辑清单' : '新建清单'}
      footer={
        <AppButton
          label={editing ? '保存修改' : '创建清单'}
          fullWidth
          onPress={submit}
        />
      }
    >
      <UIText variant="caption" tone="muted" style={styles.intro}>
        清单用来拆分一个较大的目标，条目仍然可以单独在条目页管理。清单里的条目会共享这里选的类别。
      </UIText>
      <View style={styles.field}>
        <FieldLabel label="名称" hint={`${SET_NAME_MAX} 字以内`} />
        <TextInput
          value={name}
          onChangeText={(next) => {
            setName(next);
            if (error) {
              setError('');
            }
          }}
          placeholder="如：专业课 12 章复习"
          placeholderTextColor={palette.faint}
          maxLength={SET_NAME_MAX}
          style={styles.input}
        />
      </View>
      <View style={styles.field}>
        <FieldLabel label="图标" />
        <IconChoiceGrid icons={SET_ICON_CHOICES} value={icon} onChange={setIcon} />
      </View>
      <View style={styles.field}>
        <FieldLabel label="共享类别" hint="清单里的条目都会带上" />
        <CategorySinglePicker
          categories={categories}
          value={categoryId}
          onChange={setCategoryId}
        />
      </View>
      <View style={styles.field}>
        <FieldLabel label="完成时间" hint="可留空；过期后不再显示条目" />
        <DateField
          value={deadline}
          onChange={setDeadline}
          accent={palette.brand}
          placeholder="选择完成时间"
        />
        {deadline ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setDeadline('')}
            style={({ pressed }) => [styles.clearDate, pressed && { opacity: 0.6 }]}
          >
            <UIText variant="caption" color={palette.muted}>
              清除完成时间
            </UIText>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.field}>
        <FieldLabel label="说明" hint="可选" />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="这个清单要完成什么"
          placeholderTextColor={palette.faint}
          maxLength={80}
          style={styles.input}
        />
      </View>
      {error ? (
        <UIText variant="small" color={palette.danger}>
          {error}
        </UIText>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: 14, lineHeight: 18 },
  field: { marginBottom: 16 },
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
  clearDate: { alignSelf: 'flex-start', marginTop: 6, paddingVertical: 2 }
});
