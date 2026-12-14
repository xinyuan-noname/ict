import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import type { ViewPrefs } from '../../check/viewPrefsStore';
import type { Statistic } from '../../model/statistic';
import { IconBadge, Sheet, UIText } from '../../ui/primitives';
import { palette } from '../../ui/theme';

function SettingRow({
  title,
  detail,
  value,
  onChange
}: {
  title: string;
  detail: string;
  value: boolean;
  onChange: (next: boolean) => void;
}): React.JSX.Element {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <UIText variant="bodyStrong">{title}</UIText>
        <UIText variant="caption" tone="muted" style={{ marginTop: 2, lineHeight: 17 }}>
          {detail}
        </UIText>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: palette.line, true: `${palette.brand}66` }}
        thumbColor={value ? palette.brand : palette.faint}
      />
    </View>
  );
}

export function CalendarSettingsSheet({
  visible,
  prefs,
  onChange,
  onClose
}: {
  visible: boolean;
  prefs: ViewPrefs;
  onChange: (next: Partial<ViewPrefs>) => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Sheet visible={visible} onClose={onClose} title="日历设置">
      <UIText variant="caption" tone="muted" style={styles.intro}>
        日程按天展开，并按「早上 / 下午 / 晚上 / 全天」分组。
      </UIText>
      <SettingRow
        title="显示这天完成"
        detail="在选中日期下显示已完成条目"
        value={prefs.calendarShowCompleted}
        onChange={(next) => onChange({ calendarShowCompleted: next })}
      />
      <SettingRow
        title="显示过期预警"
        detail="计划日已过且未完成的条目红色提醒"
        value={prefs.calendarShowOverdue}
        onChange={(next) => onChange({ calendarShowOverdue: next })}
      />
    </Sheet>
  );
}

export function SetSettingsSheet({
  visible,
  prefs,
  onChange,
  onClose
}: {
  visible: boolean;
  prefs: ViewPrefs;
  onChange: (next: Partial<ViewPrefs>) => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Sheet visible={visible} onClose={onClose} title="清单设置">
      <SettingRow
        title="显示已结束清单"
        detail="完成时间已过的清单会放在「已结束」分组"
        value={prefs.showEndedSets}
        onChange={(next) => onChange({ showEndedSets: next })}
      />
    </Sheet>
  );
}

export function StatsSettingsSheet({
  visible,
  statistics,
  onToggle,
  onClose
}: {
  visible: boolean;
  statistics: readonly Statistic[];
  onToggle: (statisticId: string, enabled: boolean) => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Sheet visible={visible} onClose={onClose} title="统计设置">
      <UIText variant="caption" tone="muted" style={styles.intro}>
        开关统计是否显示在统计页；关闭后不会再出现在统计页，可在这里重新打开。
      </UIText>
      {statistics.map((statistic) => (
        <View key={statistic.id} style={styles.row}>
          <IconBadge icon={statistic.name.trim().slice(0, 1)} accent={palette.brand} size={30} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <UIText variant="bodyStrong" numberOfLines={1}>
              {statistic.name}
            </UIText>
            <UIText variant="caption" tone="muted">
              {statistic.builtin ? '默认统计' : '自定义统计'} · {statistic.unit}
            </UIText>
          </View>
          <Switch
            value={statistic.enabled}
            onValueChange={(next) => onToggle(statistic.id, next)}
            trackColor={{ false: palette.line, true: `${palette.brand}66` }}
            thumbColor={statistic.enabled ? palette.brand : palette.faint}
          />
        </View>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  intro: { lineHeight: 18, marginBottom: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: palette.line
  }
});
