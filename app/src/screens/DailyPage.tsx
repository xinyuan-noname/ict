import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  customSeriesNeeds,
  type CustomPlanState,
  type CustomSeries
} from '../model/customPlan';
import { formatMonthDay } from '../shared/format';
import { businessToday } from '../model/waterGoal';
import {
  AppButton,
  IconBadge,
  PageScroll,
  Pill,
  ProgressBar,
  SectionHeader,
  Surface,
  UIText
} from '../ui/primitives';
import { palette, radius, space, useTheme } from '../ui/theme';

interface DailyRow {
  state: CustomPlanState;
  skillName: string;
  series: CustomSeries;
  keys: string[];
  done: boolean;
  doneStages: number;
}

export function DailyPage({
  plans,
  onChangePlan,
  onOpenRepeat,
  onOpenDeadline
}: {
  plans: CustomPlanState[];
  onChangePlan: (state: CustomPlanState) => void;
  onOpenRepeat: () => void;
  onOpenDeadline: () => void;
}): React.JSX.Element {
  const { feature } = useTheme();
  const today = businessToday();
  const rows = plans.flatMap((state) =>
    state.plan.skills.flatMap((skill) =>
      skill.series.map((series) => {
        const needs = customSeriesNeeds(series);
        const keys = needs.map((_, index) => `${series.id}_${index + 1}`);
        const doneStages = keys.filter((key) => {
          const target = state.itemTargets[key] ?? 1;
          return (state.itemProgress[key] ?? 0) >= target;
        }).length;
        return {
          state,
          skillName: skill.name,
          series,
          keys,
          done: keys.length > 0 && doneStages === keys.length,
          doneStages
        };
      })
    )
  );
  const deadlineRows = rows.filter(
    (row) => row.state.plan.mode === 'deadline' && !row.state.plan.archivedAt
  );
  const recurringRows = rows.filter((row) => (row.state.plan.mode ?? 'recurring') === 'recurring');
  const doneCount = rows.filter((row) => row.done).length;
  const ratio = rows.length > 0 ? doneCount / rows.length : 0;

  const toggleRow = (row: DailyRow): void => {
    const nextProgress = { ...row.state.itemProgress };
    for (const key of row.keys) {
      nextProgress[key] = row.done ? 0 : row.state.itemTargets[key] ?? 1;
    }
    onChangePlan({ ...row.state, itemProgress: nextProgress });
  };

  if (rows.length === 0) {
    return (
      <PageScroll>
        <Surface tone="soft" style={{ alignItems: 'center', paddingVertical: 30 }}>
          <IconBadge icon="☀" accent={feature.custom.main} size={52} />
          <UIText variant="h2" style={{ marginTop: 14 }}>今天还没有每日事项</UIText>
          <UIText variant="body" tone="muted" style={{ marginTop: 6, textAlign: 'center' }}>
            截止清单和 AI 生成的重复清单会汇总到这里。先在「清单管理」中开启清单。
          </UIText>
          <View style={{ flexDirection: 'row', gap: 9, marginTop: 18 }}>
            <AppButton label="重复清单" variant="secondary" onPress={onOpenRepeat} />
            <AppButton label="截止清单" variant="ghost" onPress={onOpenDeadline} />
          </View>
        </Surface>
      </PageScroll>
    );
  }

  return (
    <PageScroll>
      <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View>
              <Pill label="每日汇总" accent={feature.custom.main} dot />
              <UIText variant="h1" style={{ marginTop: 8 }}>{formatMonthDay(today)}</UIText>
            </View>
            <View style={styles.countCircle}>
              <UIText variant="h2" color={feature.custom.deep}>{doneCount}</UIText>
              <UIText variant="caption" tone="muted">/ {rows.length}</UIText>
            </View>
          </View>
          <UIText variant="small" tone="muted" style={{ marginTop: 2 }}>
            {doneCount === rows.length
              ? '今天的汇总事项已经全部完成'
              : `还有 ${rows.length - doneCount} 项待完成`}
          </UIText>
          <View style={{ marginTop: 12 }}>
            <ProgressBar ratio={ratio} color={feature.custom.main} height={8} />
          </View>
        </View>
      </Surface>

      {deadlineRows.length > 0 ? (
        <>
          <SectionHeader
            title="截止清单"
            caption={`${deadlineRows.filter((row) => row.done).length}/${deadlineRows.length} 项完成`}
            style={{ marginTop: 22 }}
          />
          <Surface padding={0} style={{ overflow: 'hidden' }}>
            {deadlineRows.map((row, index) => (
              <DailyCheckRow
                key={`${row.state.plan.id}_${row.series.id}`}
                row={row}
                last={index === deadlineRows.length - 1}
                accent={feature.custom.main}
                onToggle={() => toggleRow(row)}
              />
            ))}
          </Surface>
        </>
      ) : null}

      {recurringRows.length > 0 ? (
        <>
          <SectionHeader
            title="生成清单"
            caption={`${recurringRows.filter((row) => row.done).length}/${recurringRows.length} 项完成`}
            style={{ marginTop: 22 }}
          />
          <Surface padding={0} style={{ overflow: 'hidden' }}>
            {recurringRows.map((row, index) => (
              <DailyCheckRow
                key={`${row.state.plan.id}_${row.series.id}`}
                row={row}
                last={index === recurringRows.length - 1}
                accent={feature.custom.main}
                onToggle={() => toggleRow(row)}
              />
            ))}
          </Surface>
        </>
      ) : null}

      <UIText variant="caption" tone="faint" align="center" style={{ marginTop: 18, lineHeight: 17 }}>
        每日只汇总已开启的截止清单和生成清单；勾选会在对应清单内同步进度。
      </UIText>
    </PageScroll>
  );
}

function DailyCheckRow({
  row,
  last,
  accent,
  onToggle
}: {
  row: DailyRow;
  last: boolean;
  accent: string;
  onToggle: () => void;
}): React.JSX.Element {
  const progressText =
    row.keys.length > 1 ? `${row.doneStages}/${row.keys.length} 阶段` : row.done ? '已完成' : '待完成';
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: row.done }}
      onPress={onToggle}
      style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && { opacity: 0.72 }]}
    >
      <View style={[styles.checkbox, row.done && { backgroundColor: accent, borderColor: accent }]}>
        {row.done ? <UIText variant="caption" color={palette.white} style={{ fontWeight: '800' }}>✓</UIText> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <UIText variant="bodyStrong" numberOfLines={1} style={{ textDecorationLine: row.done ? 'line-through' : 'none' }}>
          {row.series.name}
        </UIText>
        <UIText variant="caption" tone="muted" numberOfLines={1} style={{ marginTop: 2 }}>
          {row.state.plan.title} · {row.skillName}
        </UIText>
      </View>
      <UIText variant="caption" color={row.done ? accent : palette.muted}>
        {progressText}
      </UIText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: palette.surfaceAlt, padding: 18 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countCircle: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: 8,
    backgroundColor: palette.surface
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 15,
    paddingVertical: 13,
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
    justifyContent: 'center'
  }
});
