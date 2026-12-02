import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  scheduleText,
  type Item,
  type ItemCategory,
  type ItemSet
} from '../../model/item';
import { UIText } from '../../ui/primitives';
import { palette, radius } from '../../ui/theme';

export function ItemRow({
  item,
  categories,
  set,
  onToggle,
  onOpen,
  last
}: {
  item: Item;
  categories: readonly ItemCategory[];
  set?: ItemSet;
  onToggle: () => void;
  onOpen: () => void;
  last: boolean;
}): React.JSX.Element {
  const done = Boolean(item.doneDay);
  const chips = categories.slice(0, 3);
  const extra = categories.length - chips.length;
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={done ? `取消完成 ${item.title}` : `完成 ${item.title}`}
        onPress={onToggle}
        hitSlop={6}
        style={({ pressed }) => [
          styles.checkbox,
          done && { backgroundColor: palette.success, borderColor: palette.success },
          pressed && { opacity: 0.6 }
        ]}
      >
        {done ? (
          <UIText variant="caption" color={palette.white} style={styles.tick}>
            ✓
          </UIText>
        ) : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`编辑条目 ${item.title}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.7 }]}
      >
        <UIText
          variant="bodyStrong"
          numberOfLines={2}
          style={[styles.title, done && styles.titleDone]}
        >
          {item.title}
        </UIText>
        <View style={styles.metaRow}>
          {set ? (
            <UIText variant="caption" color={palette.brand} numberOfLines={1} style={styles.setChip}>
              {set.icon} {set.name}
            </UIText>
          ) : null}
          {item.doneDay ? (
            <UIText variant="caption" color={palette.success} numberOfLines={1}>
              ✓ 完成 {shortDay(item.doneDay)}
            </UIText>
          ) : null}
          {item.dueDay ? (
            <UIText
              variant="caption"
              color={!done && item.dueDay < todayString() ? palette.danger : palette.muted}
              numberOfLines={1}
            >
              {item.doneDay ? `计划 ${shortDay(item.dueDay)}` : dueLabel(item.dueDay)}
            </UIText>
          ) : null}
          {chips.map((category) => (
            <UIText
              key={category.id}
              variant="caption"
              tone="faint"
              numberOfLines={1}
              style={styles.categoryChip}
            >
              {category.icon} {category.name}
            </UIText>
          ))}
          {extra > 0 ? (
            <UIText variant="caption" tone="faint">
              +{extra}
            </UIText>
          ) : null}
        </View>
        {item.scheduleDays && item.scheduleDays.length > 0 ? (
          <UIText
            variant="caption"
            color={done ? palette.muted : palette.brand}
            numberOfLines={2}
            style={{ marginTop: 2 }}
          >
            安排 {scheduleText(item)}
          </UIText>
        ) : item.setId ? (
          <UIText variant="caption" tone="faint" style={{ marginTop: 2 }}>
            未安排 · 不在条目页显示
          </UIText>
        ) : null}
        {item.note ? (
          <UIText variant="caption" tone="muted" numberOfLines={1} style={{ marginTop: 2 }}>
            {item.note}
          </UIText>
        ) : null}
      </Pressable>
    </View>
  );
}

function todayString(): string {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function shortDay(day: string): string {
  const [, month, date] = day.split('-');
  return `${Number(month)}月${Number(date)}日`;
}

function dueLabel(day: string): string {
  return todayString() > day ? `已过期 · ${shortDay(day)}` : `计划 ${shortDay(day)}`;
}

export function CategoryFilterBar({
  categories,
  value,
  counts,
  total,
  hasUncategorized,
  onChange
}: {
  categories: readonly ItemCategory[];
  value: readonly string[];
  counts: Record<string, number>;
  total: number;
  hasUncategorized: boolean;
  onChange: (categoryIds: string[]) => void;
}): React.JSX.Element {
  const options = [
    { id: '', label: '全部', icon: '', count: total },
    ...categories.map((category) => ({
      id: category.id,
      label: category.name,
      icon: category.icon,
      count: counts[category.id] ?? 0
    })),
    ...(hasUncategorized
      ? [{ id: '__none__', label: '未分类', icon: '·', count: counts.__none__ ?? 0 }]
      : [])
  ];
  const toggle = (id: string): void => {
    if (!id) {
      onChange([]);
      return;
    }
    onChange(
      value.includes(id) ? value.filter((entry) => entry !== id) : [...value, id]
    );
  };
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.filterRow}
      style={{ marginBottom: 12 }}
    >
      {options.map((option) => {
        const active = option.id ? value.includes(option.id) : value.length === 0;
        return (
          <Pressable
            key={option.id || 'all'}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => toggle(option.id)}
            style={[
              styles.filterChip,
              active && { backgroundColor: palette.brand, borderColor: palette.brand }
            ]}
          >
            <UIText
              variant="caption"
              color={active ? palette.white : palette.muted}
              style={{ fontWeight: active ? '700' : '500' }}
            >
              {option.icon ? `${option.icon} ` : ''}
              {option.label}
              {option.count > 0 ? ` ${option.count}` : ''}
            </UIText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** 条目可多选类别。 */
export function CategoryMultiPicker({
  categories,
  value,
  onChange
}: {
  categories: readonly ItemCategory[];
  value: readonly string[];
  onChange: (categoryIds: string[]) => void;
}): React.JSX.Element {
  const toggle = (categoryId: string): void => {
    onChange(
      value.includes(categoryId)
        ? value.filter((id) => id !== categoryId)
        : [...value, categoryId]
    );
  };
  if (categories.length === 0) {
    return (
      <UIText variant="caption" tone="faint">
        还没有类别，点页面右上角齿轮创建
      </UIText>
    );
  }
  return (
    <View style={styles.wrap}>
      {categories.map((category) => {
        const active = value.includes(category.id);
        return (
          <Pressable
            key={category.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => toggle(category.id)}
            style={[
              styles.choice,
              active && { borderColor: palette.brand, backgroundColor: palette.brandTint }
            ]}
          >
            <UIText
              variant="caption"
              color={active ? palette.brand : palette.muted}
              style={{ fontWeight: active ? '700' : '500' }}
            >
              {category.icon} {category.name}
            </UIText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 清单共享一个条目类别：单选。 */
export function CategorySinglePicker({
  categories,
  value,
  onChange
}: {
  categories: readonly ItemCategory[];
  value: string;
  onChange: (categoryId: string) => void;
}): React.JSX.Element {
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: value === '' }}
        onPress={() => onChange('')}
        style={[styles.choice, value === '' && styles.choiceActive]}
      >
        <UIText variant="caption" color={value === '' ? palette.brand : palette.muted}>
          不设类别
        </UIText>
      </Pressable>
      {categories.map((category) => {
        const active = value === category.id;
        return (
          <Pressable
            key={category.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(category.id)}
            style={[styles.choice, active && styles.choiceActive]}
          >
            <UIText variant="caption" color={active ? palette.brand : palette.muted}>
              {category.icon} {category.name}
            </UIText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SetPicker({
  sets,
  value,
  onChange
}: {
  sets: readonly ItemSet[];
  value: string;
  onChange: (setId: string) => void;
}): React.JSX.Element {
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: value === '' }}
        onPress={() => onChange('')}
        style={[styles.choice, value === '' && styles.choiceActive]}
      >
        <UIText variant="caption" color={value === '' ? palette.brand : palette.muted}>
          不归入清单
        </UIText>
      </Pressable>
      {sets.map((set) => {
        const active = value === set.id;
        return (
          <Pressable
            key={set.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(set.id)}
            style={[styles.choice, active && styles.choiceActive]}
          >
            <UIText variant="caption" color={active ? palette.brand : palette.muted}>
              {set.icon} {set.name}
            </UIText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function IconChoiceGrid({
  icons,
  value,
  onChange
}: {
  icons: readonly string[];
  value: string;
  onChange: (icon: string) => void;
}): React.JSX.Element {
  return (
    <View style={styles.wrap}>
      {icons.map((icon) => {
        const active = icon === value;
        return (
          <Pressable
            key={icon}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(icon)}
            style={[styles.iconCell, active && styles.choiceActive]}
          >
            <UIText style={styles.iconGlyph}>{icon}</UIText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function FieldLabel({
  label,
  hint
}: {
  label: string;
  hint?: string;
}): React.JSX.Element {
  return (
    <View style={styles.fieldLabelRow}>
      <UIText variant="caption" tone="muted" style={styles.fieldLabel}>
        {label}
      </UIText>
      {hint ? (
        <UIText variant="caption" tone="faint">
          {hint}
        </UIText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: palette.surface
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line },
  checkbox: {
    width: 23,
    height: 23,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: palette.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1
  },
  tick: { fontWeight: '800', lineHeight: 14 },
  rowMain: { flex: 1, minWidth: 0 },
  title: { fontSize: 14, lineHeight: 20 },
  titleDone: { color: palette.muted, textDecorationLine: 'line-through' },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 3
  },
  setChip: { fontWeight: '700' },
  categoryChip: { fontSize: 10.5 },
  filterRow: { gap: 8, paddingRight: 4 },
  filterChip: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 6
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 6
  },
  choiceActive: { borderColor: palette.brand, backgroundColor: palette.brandTint },
  iconCell: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center'
  },
  iconGlyph: { fontSize: 19, lineHeight: 24 },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7
  },
  fieldLabel: { fontWeight: '700' }
});
