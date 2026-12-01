import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  isCheckDone,
  setDayTotals,
  type Check,
  type CheckCategory,
  type CheckLogs,
  type CheckSet
} from '../../model/checkUnit';
import { IconBadge, Pill, ProgressBar, Surface, UIText } from '../../ui/primitives';
import { palette, radius } from '../../ui/theme';

/** 最小单位 check 的一行：勾选框 + 标题。今日、日历共用。 */
export function CheckRow({
  check,
  done,
  accent,
  onPress,
  last
}: {
  check: Check;
  done: boolean;
  accent: string;
  onPress: () => void;
  last: boolean;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && { opacity: 0.7 }]}
    >
      <IconBadge icon={check.icon || '✓'} accent={done ? palette.success : accent} size={30} />
      <UIText
        variant="bodyStrong"
        numberOfLines={2}
        style={[styles.rowTitle, done && styles.rowTitleDone]}
      >
        {check.title}
      </UIText>
      <View
        style={[
          styles.checkbox,
          { borderColor: done ? accent : palette.line, backgroundColor: done ? accent : 'transparent' }
        ]}
      >
        {done ? (
          <UIText variant="caption" color={palette.white} style={styles.tick}>
            ✓
          </UIText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** 一个 check 集的卡片：标题 + 进度 + 所有 check。 */
export function CheckSetCard({
  set,
  logs,
  day,
  accent,
  onToggle,
  showEmptyHint = true,
  action
}: {
  set: CheckSet;
  logs: CheckLogs;
  day: string;
  accent: string;
  onToggle: (checkId: string) => void;
  showEmptyHint?: boolean;
  action?: React.ReactNode;
}): React.JSX.Element {
  const totals = setDayTotals(set, logs, day);
  const ratio = totals.total > 0 ? totals.done / totals.total : 0;
  const complete = totals.total > 0 && totals.done === totals.total;
  return (
    <Surface padding={0} radiusValue={radius.lg} style={styles.card}>
      <View style={styles.cardHead}>
        <IconBadge icon={set.icon} accent={accent} size={34} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <UIText variant="bodyStrong" numberOfLines={1}>
            {set.name}
          </UIText>
          <UIText variant="caption" color={complete ? palette.success : accent} style={styles.cardSub}>
            {totals.done}/{totals.total} 完成
          </UIText>
        </View>
        {action}
        {complete ? <Pill label="已完成" accent={palette.success} /> : null}
      </View>
      <View style={styles.cardProgress}>
        <ProgressBar
          ratio={ratio}
          color={complete ? palette.success : accent}
          height={4}
        />
      </View>
      {set.checks.length === 0 && showEmptyHint ? (
        <View style={styles.emptyChecks}>
          <UIText variant="caption" tone="muted">
            这个 check 集还没有条目
          </UIText>
        </View>
      ) : (
        set.checks.map((check, index) => (
          <CheckRow
            key={check.id}
            check={check}
            done={isCheckDone(logs, check.id, day)}
            accent={accent}
            last={index === set.checks.length - 1}
            onPress={() => onToggle(check.id)}
          />
        ))
      )}
    </Surface>
  );
}

export function IconChoiceGrid({
  icons,
  value,
  onChange,
  accent
}: {
  icons: readonly string[];
  value: string;
  onChange: (icon: string) => void;
  accent: string;
}): React.JSX.Element {
  return (
    <View style={styles.iconGrid}>
      {icons.map((icon) => {
        const active = icon === value;
        return (
          <Pressable
            key={icon}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(icon)}
            style={[
              styles.iconCell,
              active && { borderColor: accent, backgroundColor: `${accent}16` }
            ]}
          >
            <UIText style={styles.iconGlyph}>{icon}</UIText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function CategoryChips({
  categories,
  value,
  onChange,
  accent
}: {
  categories: readonly CheckCategory[];
  value: string;
  onChange: (categoryId: string) => void;
  accent: string;
}): React.JSX.Element {
  return (
    <View style={styles.chips}>
      {categories.map((category) => {
        const active = category.id === value;
        return (
          <Pressable
            key={category.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(category.id)}
            style={[
              styles.chip,
              active && { borderColor: accent, backgroundColor: `${accent}14` }
            ]}
          >
            <UIText
              variant="caption"
              color={active ? accent : palette.muted}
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
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: palette.surface
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line },
  rowTitle: { flex: 1, minWidth: 0 },
  rowTitleDone: { color: palette.muted, textDecorationLine: 'line-through' },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  tick: { fontWeight: '800', lineHeight: 14 },
  card: { overflow: 'hidden', marginBottom: 10 },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 13,
    paddingBottom: 7
  },
  cardSub: { marginTop: 2, fontWeight: '700' },
  cardProgress: { paddingHorizontal: 14, paddingBottom: 10 },
  emptyChecks: { paddingHorizontal: 14, paddingBottom: 14 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7
  },
  fieldLabel: { fontWeight: '700' }
});
