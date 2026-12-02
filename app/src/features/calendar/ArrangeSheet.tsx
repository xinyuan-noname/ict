import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  ITEM_SLOTS,
  isSetActive,
  scheduleText,
  type Item,
  type ItemSlot,
  type ItemsState
} from '../../model/item';
import { AppButton, Segmented, Sheet, UIText } from '../../ui/primitives';
import { palette, radius } from '../../ui/theme';

function dayText(day: string): string {
  return `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`;
}

export function ArrangeSheet({
  visible,
  state,
  day,
  onClose,
  onSaveItem
}: {
  visible: boolean;
  state: ItemsState;
  day: string;
  onClose: () => void;
  onSaveItem: (item: Item) => void;
}): React.JSX.Element {
  const activeSets = useMemo(
    () => state.sets.filter((set) => isSetActive(set, day)),
    [state.sets, day]
  );
  const setIds = useMemo(() => new Set(activeSets.map((set) => set.id)), [activeSets]);
  const listItems = useMemo(
    () => state.items.filter((item) => item.setId && setIds.has(item.setId)),
    [state.items, setIds]
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [slot, setSlot] = useState<ItemSlot>('anytime');
  const alreadyIds = useMemo(
    () =>
      new Set(
        listItems
          .filter((item) => item.scheduleDays?.includes(day))
          .map((item) => item.id)
      ),
    [listItems, day]
  );

  useEffect(() => {
    if (!visible) {
      return;
    }
    setSelected([]);
    setSlot('anytime');
  }, [visible, day, listItems]);

  const toggle = (id: string): void => {
    if (alreadyIds.has(id)) {
      return;
    }
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id]
    );
  };

  const save = (): void => {
    for (const item of listItems) {
      if (!selected.includes(item.id)) {
        continue;
      }
      const days = [...new Set([...(item.scheduleDays ?? []), day])].sort();
      onSaveItem({ ...item, scheduleDays: days, slot });
    }
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`安排到 ${dayText(day)}`}
      footer={
        <AppButton
          label={selected.length > 0 ? `保存安排（${selected.length} 条）` : '完成'}
          fullWidth
          onPress={save}
        />
      }
    >
      <UIText variant="caption" tone="muted" style={styles.intro}>
        已在这一天的条目标记为已安排；勾选其他清单条目可追加到这一天，时段只应用到新追加的条目。
      </UIText>
      <View style={styles.slotRow}>
        <UIText variant="caption" tone="muted">
          时段
        </UIText>
        <Segmented
          options={ITEM_SLOTS}
          value={slot}
          onChange={setSlot}
          accent={palette.brand}
          compact
          style={{ flex: 1 }}
        />
      </View>
      <View style={styles.toolRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            setSelected(
              listItems
                .filter((item) => !alreadyIds.has(item.id))
                .map((item) => item.id)
            )
          }
        >
          <UIText variant="caption" color={palette.brand} style={{ fontWeight: '700' }}>
            全选可追加
          </UIText>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setSelected([])}>
          <UIText variant="caption" tone="muted">
            清空
          </UIText>
        </Pressable>
      </View>

      {listItems.length === 0 ? (
        <UIText variant="small" tone="muted" align="center" style={{ paddingVertical: 20 }}>
          清单里还没有条目，先在清单里添加。
        </UIText>
      ) : (
        activeSets.map((set) => {
          const items = listItems.filter((item) => item.setId === set.id);
          if (items.length === 0) {
            return null;
          }
          return (
            <View key={set.id} style={styles.group}>
              <UIText variant="caption" color={palette.muted} style={styles.groupTitle}>
                {set.icon} {set.name}
              </UIText>
              <View style={styles.groupCard}>
                {items.map((item, index) => {
                  const already = alreadyIds.has(item.id);
                  const checked = already || selected.includes(item.id);
                  const text = scheduleText(item);
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`安排 ${item.title}`}
                      accessibilityState={{ checked, disabled: already }}
                      onPress={() => toggle(item.id)}
                      style={[
                        styles.row,
                        index < items.length - 1 && styles.rowBorder,
                        already && { opacity: 0.55 }
                      ]}
                    >
                      <View style={[styles.checkbox, checked && styles.checkboxOn]}>
                        {checked ? (
                          <UIText variant="caption" color={palette.white} style={{ fontWeight: '800' }}>
                            ✓
                          </UIText>
                        ) : null}
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <UIText variant="small" numberOfLines={2}>
                          {item.title}
                        </UIText>
                        <UIText variant="caption" tone="faint" numberOfLines={1} style={{ marginTop: 2 }}>
                          {already ? '已安排在这一天 · ' : ''}
                          {text || '尚未安排'}
                        </UIText>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  intro: { lineHeight: 18, marginBottom: 10 },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  toolRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8
  },
  group: { marginTop: 10 },
  groupTitle: { fontWeight: '700', marginBottom: 5 },
  groupCard: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.md,
    backgroundColor: palette.surface,
    overflow: 'hidden'
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: palette.line,
    alignItems: 'center',
    justifyContent: 'center'
  },
  checkboxOn: { backgroundColor: palette.brand, borderColor: palette.brand }
});
