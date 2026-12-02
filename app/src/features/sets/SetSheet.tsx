import React, { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import {
  SET_ICON_CHOICES,
  SET_NAME_MAX,
  type ItemSet
} from '../../model/item';
import { AppButton, Sheet, UIText } from '../../ui/primitives';
import { palette, radius } from '../../ui/theme';
import { FieldLabel, IconChoiceGrid } from '../items/itemUi';

export interface SetDraft {
  name: string;
  icon: string;
  description: string;
}

export function SetSheet({
  visible,
  set,
  onClose,
  onSubmit
}: {
  visible: boolean;
  set: ItemSet | null;
  onClose: () => void;
  onSubmit: (draft: SetDraft) => void;
}): React.JSX.Element {
  const editing = set !== null;
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('📚');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) {
      return;
    }
    setName(set?.name ?? '');
    setIcon(set?.icon ?? '📚');
    setDescription(set?.description ?? '');
    setError('');
  }, [visible, set]);

  const submit = (): void => {
    const nextName = name.trim();
    if (!nextName) {
      setError('先给清单集起个名字');
      return;
    }
    onSubmit({
      name: nextName.slice(0, SET_NAME_MAX),
      icon,
      description: description.trim().slice(0, 80)
    });
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={editing ? '编辑清单集' : '新建清单集'}
      footer={
        <AppButton
          label={editing ? '保存修改' : '创建清单集'}
          fullWidth
          onPress={submit}
        />
      }
    >
      <UIText variant="caption" tone="muted" style={styles.intro}>
        清单集用来拆分一个较大的目标（如 12 章复习、项目交付），条目仍然可以单独在条目页管理。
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
        <FieldLabel label="说明" hint="可选" />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="这个清单集要完成什么"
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
  }
});
