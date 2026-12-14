import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  ITEM_SLOTS,
  ITEM_TITLE_MAX,
  type Item,
  type ItemCategory,
  type ItemSet,
  type ItemSlot
} from '../../model/item';
import { showDialog } from '../../components/AppDialog';
import { DateField } from '../../ui/DateField';
import { AppButton, Segmented, Sheet, UIText } from '../../ui/primitives';
import { palette, radius } from '../../ui/theme';
import { CategoryMultiPicker, FieldLabel, SetPicker } from './itemUi';

export interface ItemDraft {
  title: string;
  categoryIds: string[];
  setId: string;
  scheduleDays: string[];
  slot: ItemSlot;
  dueDay: string;
  note: string;
}

export function ItemSheet({
  visible,
  item,
  categories,
  sets,
  defaultCategoryId,
  defaultSetId,
  defaultDueDay,
  defaultScheduleDays,
  onClose,
  onSubmit,
  onDelete
}: {
  visible: boolean;
  item: Item | null;
  categories: readonly ItemCategory[];
  sets: readonly ItemSet[];
  defaultCategoryId?: string;
  defaultSetId?: string;
  defaultDueDay?: string;
  defaultScheduleDays?: readonly string[];
  onClose: () => void;
  onSubmit: (draft: ItemDraft) => void;
  onDelete?: (item: Item) => void;
}): React.JSX.Element {
  const editing = item !== null;
  const [title, setTitle] = useState('');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [setId, setSetId] = useState('');
  const [scheduleDays, setScheduleDays] = useState<string[]>([]);
  const [slot, setSlot] = useState<ItemSlot>('anytime');
  const [dueDay, setDueDay] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) {
      return;
    }
    setTitle(item?.title ?? '');
    setCategoryIds(
      item
        ? item.categoryIds
        : defaultCategoryId
          ? [defaultCategoryId]
          : []
    );
    setSetId(item?.setId ?? defaultSetId ?? '');
    setScheduleDays(
      item?.scheduleDays ?? [...(defaultScheduleDays ?? [])]
    );
    setSlot(item?.slot ?? 'anytime');
    setDueDay(item?.dueDay ?? defaultDueDay ?? '');
    setNote(item?.note ?? '');
    setError('');
  }, [
    visible,
    item,
    defaultCategoryId,
    defaultSetId,
    defaultDueDay,
    defaultScheduleDays
  ]);

  const submit = (): void => {
    const nextTitle = title.trim();
    if (!nextTitle) {
      setError('先写清楚这条目要做什么');
      return;
    }
    onSubmit({
      title: nextTitle.slice(0, ITEM_TITLE_MAX),
      categoryIds,
      setId,
      scheduleDays: setId ? scheduleDays : [],
      slot,
      dueDay,
      note: note.trim().slice(0, 120)
    });
  };

  const confirmDelete = (): void => {
    if (!item || !onDelete) {
      return;
    }
    showDialog({
      title: '删除条目',
      message: `删除「${item.title}」后不可恢复。`,
      confirmText: '删除',
      destructive: true,
      onConfirm: () => onDelete(item)
    });
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={editing ? '编辑条目' : '新建条目'}
      footer={<AppButton label={editing ? '保存修改' : '添加条目'} fullWidth onPress={submit} />}
    >
      <UIText variant="caption" tone="muted" style={styles.intro}>
        条目是一次性任务；可以设多个类别，也可以归入某个清单。
      </UIText>

      <View style={styles.field}>
        <FieldLabel label="要做什么" hint={`${ITEM_TITLE_MAX} 字以内`} />
        <TextInput
          value={title}
          onChangeText={(next) => {
            setTitle(next);
            if (error) {
              setError('');
            }
          }}
          placeholder="如：完成第一章·笔记"
          placeholderTextColor={palette.faint}
          maxLength={ITEM_TITLE_MAX}
          style={styles.input}
        />
      </View>

      <View style={styles.field}>
        <FieldLabel label="类别" hint="可多选" />
        <CategoryMultiPicker categories={categories} value={categoryIds} onChange={setCategoryIds} />
      </View>

      <View style={styles.field}>
        <FieldLabel label="清单" hint="可选" />
        <SetPicker sets={sets} value={setId} onChange={setSetId} />
      </View>

      <View style={styles.field}>
        <FieldLabel label="计划日" hint="可选，用于日历" />
        <DateField
          value={dueDay}
          onChange={setDueDay}
          accent={palette.brand}
          placeholder="选择计划日"
        />
        {dueDay ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setDueDay('')}
            style={({ pressed }) => [styles.clearDate, pressed && { opacity: 0.6 }]}
          >
            <UIText variant="caption" color={palette.muted}>
              清除计划日
            </UIText>
          </Pressable>
        ) : null}
      </View>

      {setId ? (
        <View style={styles.field}>
          <FieldLabel label="安排" hint="只有安排的日期才出现在条目页" />
          {scheduleDays.length === 0 ? (
            <UIText variant="caption" color={palette.danger} style={{ marginBottom: 8 }}>
              未安排：保存后不会出现在条目页，可在清单或日历里安排。
            </UIText>
          ) : (
            <View style={styles.scheduleWrap}>
              {scheduleDays.map((day) => (
                <Pressable
                  key={day}
                  accessibilityRole="button"
                  accessibilityLabel={`移除安排 ${day}`}
                  onPress={() => setScheduleDays((prev) => prev.filter((entry) => entry !== day))}
                  style={styles.scheduleChip}
                >
                  <UIText variant="caption" color={palette.brand}>
                    {Number(day.slice(5, 7))}月{Number(day.slice(8))}日 ✕
                  </UIText>
                </Pressable>
              ))}
            </View>
          )}
          <Segmented
            options={ITEM_SLOTS}
            value={slot}
            onChange={setSlot}
            accent={palette.brand}
            compact
            style={{ marginBottom: 8 }}
          />
          <DateField
            value=""
            onChange={(day) => {
              if (!day) {
                return;
              }
              setScheduleDays((prev) =>
                prev.includes(day) ? prev : [...prev, day].sort()
              );
            }}
            accent={palette.brand}
            placeholder="添加安排日期"
          />
        </View>
      ) : null}

      <View style={styles.field}>
        <FieldLabel label="备注" hint="可选" />
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="补充说明"
          placeholderTextColor={palette.faint}
          maxLength={120}
          style={styles.input}
        />
      </View>

      {error ? (
        <UIText variant="small" color={palette.danger} style={{ marginTop: 4 }}>
          {error}
        </UIText>
      ) : null}

      {editing && onDelete ? (
        <Pressable
          accessibilityRole="button"
          onPress={confirmDelete}
          style={({ pressed }) => [styles.deleteRow, pressed && { opacity: 0.6 }]}
        >
          <UIText variant="small" color={palette.danger} style={{ fontWeight: '700' }}>
            删除这条目
          </UIText>
        </Pressable>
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
  clearDate: { alignSelf: 'flex-start', marginTop: 6, paddingVertical: 2 },
  scheduleWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  scheduleChip: {
    borderWidth: 1,
    borderColor: `${palette.brand}55`,
    backgroundColor: `${palette.brand}0d`,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  deleteRow: { alignSelf: 'center', paddingVertical: 12 }
});
