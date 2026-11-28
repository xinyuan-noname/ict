import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { palette, radius } from './theme';
import { UIText } from './primitives';

export interface DateFieldProps {
  value: string;
  onChange: (value: string) => void;
  accent?: string;
  placeholder?: string;
}

const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function monthLabel(date: Date): string {
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`;
}

export function DateField({
  value,
  onChange,
  accent = palette.brand,
  placeholder = '选择截止日期'
}: DateFieldProps): React.JSX.Element {
  const selected = parseDate(value);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState<Date>(selected ?? new Date());

  useEffect(() => {
    const next = parseDate(value);
    if (next) {
      setMonth(new Date(next.getFullYear(), next.getMonth(), 1));
    }
  }, [value]);

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7; // Monday first
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [
      ...Array.from({ length: offset }, () => null),
      ...Array.from({ length: days }, (_, index) => index + 1)
    ];
  }, [month]);

  const changeMonth = (delta: number): void => {
    setMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={value || placeholder}
        onPress={() => setOpen((next) => !next)}
        style={[styles.field, open && { borderColor: accent }]}
      >
        <UIText variant="body" color={value ? palette.ink : palette.faint}>
          {value || placeholder}
        </UIText>
        <UIText variant="caption" tone="muted">📅</UIText>
      </Pressable>

      {open ? (
        <View style={styles.calendar}>
          <View style={styles.calendarHeader}>
            <Pressable accessibilityRole="button" onPress={() => changeMonth(-1)} style={styles.nav}>
              <UIText variant="bodyStrong">‹</UIText>
            </Pressable>
            <UIText variant="bodyStrong">{monthLabel(month)}</UIText>
            <Pressable accessibilityRole="button" onPress={() => changeMonth(1)} style={styles.nav}>
              <UIText variant="bodyStrong">›</UIText>
            </Pressable>
          </View>
          <View style={styles.weekRow}>
            {WEEK.map((label) => (
              <View key={label} style={styles.cell}>
                <UIText variant="caption" tone="faint" style={{ fontSize: 10 }}>{label}</UIText>
              </View>
            ))}
          </View>
          <View style={styles.grid}>
            {cells.map((day, index) => {
              if (!day) {
                return <View key={`blank-${index}`} style={styles.cell} />;
              }
              const date = new Date(month.getFullYear(), month.getMonth(), day);
              const key = formatDate(date);
              const active = key === value;
              const today = key === formatDate(new Date());
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    onChange(key);
                    setOpen(false);
                  }}
                  style={styles.cell}
                >
                  <View
                    style={[
                      styles.day,
                      today && { borderColor: accent },
                      active && { backgroundColor: accent, borderColor: accent }
                    ]}
                  >
                    <UIText
                      variant="caption"
                      color={active ? '#FFFFFF' : palette.ink}
                      style={{ fontWeight: active ? '800' : '500' }}
                    >
                      {day}
                    </UIText>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const today = new Date();
                setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
              }}
            >
              <UIText variant="caption" color={accent} style={{ fontWeight: '700' }}>回到本月</UIText>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)}>
              <UIText variant="caption" tone="muted">收起</UIText>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  calendar: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.md,
    backgroundColor: palette.surface,
    padding: 10
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6
  },
  nav: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceAlt
  },
  weekRow: { flexDirection: 'row', flexWrap: 'wrap' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: `${100 / 7}%`,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3
  },
  day: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center'
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: palette.line
  }
});
