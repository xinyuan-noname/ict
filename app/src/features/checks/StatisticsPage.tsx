import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  STATISTIC_ICON_CHOICES,
  STATISTIC_KINDS,
  STATISTIC_PRESETS,
  createStatistic,
  statisticGap,
  statisticKindLabel,
  statisticMet,
  statisticProgress,
  statisticStatusText,
  statisticStreak,
  statisticTrend,
  statisticValue,
  withStatisticValue,
  type Statistic,
  type StatisticKind,
  type StatisticPreset
} from '../../model/statistic';
import { IconChoiceGrid, FieldLabel } from './checkUi';
import {
  AppButton,
  IconBadge,
  PageScroll,
  Pill,
  ProgressBar,
  SectionHeader,
  Segmented,
  Sheet,
  StatTile,
  Surface,
  UIText
} from '../../ui/primitives';
import { palette, radius, useTheme } from '../../ui/theme';
import { showDialog } from '../../components/AppDialog';

export interface StatisticsPageProps {
  statistics: Statistic[];
  today: string;
  onChange: (next: Statistic[]) => void;
}

/** 统计：每日达到型 / 限额型。独立于 check，不进入「今日」。 */
export function StatisticsPage({
  statistics,
  today,
  onChange
}: StatisticsPageProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const deep = feature.custom.deep;

  const [editingId, setEditingId] = useState<string>('');
  const [valueText, setValueText] = useState<string>('');
  const [recordError, setRecordError] = useState<string>('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingInfoId, setEditingInfoId] = useState<string>('');
  const [draftName, setDraftName] = useState('');
  const [draftUnit, setDraftUnit] = useState('次');
  const [draftTarget, setDraftTarget] = useState('10');
  const [draftKind, setDraftKind] = useState<StatisticKind>('daily-reach');
  const [draftIcon, setDraftIcon] = useState('📊');
  const [createError, setCreateError] = useState('');

  const editing = statistics.find((item) => item.id === editingId) ?? null;
  const metCount = statistics.filter((item) => statisticMet(item, today)).length;

  const openRecord = (statistic: Statistic): void => {
    setEditingId(statistic.id);
    const current = statisticValue(statistic, today);
    setValueText(current > 0 ? String(current) : '');
    setRecordError('');
  };

  const closeRecord = (): void => {
    setEditingId('');
    setValueText('');
    setRecordError('');
  };

  const saveRecord = (): void => {
    if (!editing) {
      return;
    }
    const parsed = Number.parseFloat(valueText.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) {
      setRecordError('请输入今天记录到的数值');
      return;
    }
    const next = statistics.map((item) =>
      item.id === editing.id ? withStatisticValue(item, today, parsed) : item
    );
    onChange(next);
    closeRecord();
  };

  const clearToday = (): void => {
    if (!editing) {
      return;
    }
    onChange(
      statistics.map((item) =>
        item.id === editing.id ? withStatisticValue(item, today, 0) : item
      )
    );
    closeRecord();
  };

  const openCreate = (): void => {
    setEditingInfoId('');
    setDraftName('');
    setDraftUnit('次');
    setDraftTarget('10');
    setDraftKind('daily-reach');
    setDraftIcon('📊');
    setCreateError('');
    setFormOpen(true);
  };

  const openEditInfo = (statistic: Statistic): void => {
    setEditingInfoId(statistic.id);
    setDraftName(statistic.name);
    setDraftUnit(statistic.unit);
    setDraftTarget(String(statistic.target));
    setDraftKind(statistic.kind);
    setDraftIcon(statistic.icon);
    setCreateError('');
    setFormOpen(true);
  };

  const closeForm = (): void => {
    setFormOpen(false);
    setEditingInfoId('');
    setCreateError('');
  };

  const submitForm = (): void => {
    const name = draftName.trim();
    if (!name) {
      setCreateError('先给统计起个名字，例如「饮水」');
      return;
    }
    const target = Number.parseFloat(draftTarget.replace(',', '.'));
    if (!Number.isFinite(target) || target <= 0) {
      setCreateError('每日目标需要大于 0');
      return;
    }
    const unit = draftUnit.trim() || '次';
    if (editingInfoId) {
      onChange(
        statistics.map((item) =>
          item.id === editingInfoId
            ? { ...item, name, icon: draftIcon, unit, kind: draftKind, target: Math.max(1, Math.round(target)) }
            : item
        )
      );
    } else {
      onChange([
        ...statistics,
        createStatistic({ name, icon: draftIcon, unit, kind: draftKind, target })
      ]);
    }
    closeForm();
  };

  const deleteStatistic = (statistic: Statistic): void => {
    showDialog({
      title: '删除统计',
      message: `删除「${statistic.name}」后，它的历史记录也会一起删除。`,
      confirmText: '删除',
      destructive: true,
      onConfirm: () => {
        onChange(statistics.filter((item) => item.id !== statistic.id));
        closeRecord();
      }
    });
  };

  const applyPreset = (preset: StatisticPreset): void => {
    setDraftName(preset.name);
    setDraftIcon(preset.icon);
    setDraftUnit(preset.unit);
    setDraftKind(preset.kind);
    setDraftTarget(String(preset.target));
    setCreateError('');
  };

  const recordQuickAdd = (delta: number): void => {
    const base = Number.parseFloat(valueText.replace(',', '.'));
    const start = Number.isFinite(base) ? base : 0;
    setValueText(String(Math.max(0, Math.round(start + delta))));
    setRecordError('');
  };

  const quickStep = editing ? Math.max(1, Math.round(editing.target / 4)) : 1;

  return (
    <PageScroll>
      <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
        <View style={styles.hero}>
          <Pill label="每日数值" accent={accent} dot />
          <UIText variant="h1" style={{ marginTop: 8 }}>
            每日记录
          </UIText>
          <UIText variant="small" tone="muted" style={styles.heroText}>
            饮水、运动、花销这类需要累计数值的目标，单独建成统计；{'\n'}
            它们有每日目标，但不算进「今日」的 check 完成度。
          </UIText>
          <View style={styles.heroStats}>
            <StatTile value={`${metCount}/${statistics.length}`} label="今日达标" accent={deep} />
            <StatTile value={statistics.length} unit="项" label="统计项目" accent={deep} />
          </View>
        </View>
      </Surface>

      {statistics.length === 0 ? (
        <Surface tone="soft" style={styles.emptyCard}>
          <IconBadge icon="📊" accent={accent} size={48} />
          <UIText variant="h2" style={{ marginTop: 12 }}>
            还没有统计
          </UIText>
          <UIText variant="small" tone="muted" align="center" style={{ marginTop: 5, lineHeight: 19 }}>
            比如每天喝够 2000 ml 水、运动 30 分钟、花销不超过 100 元。
          </UIText>
          <AppButton
            label="＋ 新建统计"
            accent={accent}
            onPress={openCreate}
            fullWidth
            style={{ marginTop: 14 }}
          />
        </Surface>
      ) : (
        <>
          <SectionHeader
            title="我的统计"
            caption="点卡片记录今天的数值"
            accent={accent}
            style={{ marginTop: 22 }}
          />
          {statistics.map((statistic) => (
            <StatisticCard
              key={statistic.id}
              statistic={statistic}
              today={today}
              accent={accent}
              onPress={() => openRecord(statistic)}
            />
          ))}
          <AppButton
            label="＋ 新建统计"
            variant="secondary"
            accent={accent}
            onPress={openCreate}
            fullWidth
            style={{ marginTop: 6 }}
          />
        </>
      )}

      <UIText variant="caption" tone="faint" align="center" style={styles.footerHint}>
        统计按天记录数值；每日目标只在「统计」里计算达标。
      </UIText>

      <Sheet
        visible={editing !== null}
        onClose={closeRecord}
        title={editing ? `记录 · ${editing.name}` : '记录'}
        footer={
          <AppButton label="保存今天的记录" accent={accent} fullWidth onPress={saveRecord} />
        }
      >
        {editing ? (
          <>
            <UIText variant="small" tone="muted" style={{ lineHeight: 19 }}>
              {editing.kind === 'daily-limit'
                ? `每日上限 ${editing.target} ${editing.unit}`
                : `每日目标 ${editing.target} ${editing.unit}`}
              {' · '}
              {statisticKindLabel(editing.kind)}
            </UIText>
            <View style={styles.recordInputRow}>
              <TextInput
                value={valueText}
                onChangeText={(next) => {
                  setValueText(next);
                  setRecordError('');
                }}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={palette.faint}
                style={styles.recordInput}
              />
              <UIText variant="h2" tone="muted">
                {editing.unit}
              </UIText>
            </View>
            <View style={styles.quickRow}>
              {[quickStep, quickStep * 2, editing.target].map((step, index) => (
                <Pressable
                  key={`${step}_${index}`}
                  accessibilityRole="button"
                  onPress={() => recordQuickAdd(step)}
                  style={({ pressed }) => [styles.quickChip, pressed && { opacity: 0.65 }]}
                >
                  <UIText variant="caption" color={accent} style={{ fontWeight: '700' }}>
                    ＋{step}
                  </UIText>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                onPress={clearToday}
                style={({ pressed }) => [styles.quickChip, pressed && { opacity: 0.65 }]}
              >
                <UIText variant="caption" color={palette.muted} style={{ fontWeight: '700' }}>
                  清零
                </UIText>
              </Pressable>
            </View>
            <UIText variant="caption" tone="muted" style={styles.recordStatus}>
              {statisticStatusText(editing, today)}
            </UIText>
            {recordError ? (
              <UIText variant="caption" color={palette.danger} style={{ marginTop: 8 }}>
                {recordError}
              </UIText>
            ) : null}
            <View style={styles.recordActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  const target = editing;
                  closeRecord();
                  if (target) {
                    openEditInfo(target);
                  }
                }}
                style={({ pressed }) => [styles.recordAction, pressed && { opacity: 0.6 }]}
              >
                <UIText variant="caption" color={accent} style={{ fontWeight: '700' }}>
                  编辑名称与目标
                </UIText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => deleteStatistic(editing)}
                style={({ pressed }) => [styles.recordAction, pressed && { opacity: 0.6 }]}
              >
                <UIText variant="caption" color={palette.danger} style={{ fontWeight: '700' }}>
                  删除统计
                </UIText>
              </Pressable>
            </View>
          </>
        ) : null}
      </Sheet>

      <Sheet
        visible={formOpen}
        onClose={closeForm}
        title={editingInfoId ? '编辑统计' : '新建统计'}
        footer={
          <AppButton
            label={editingInfoId ? '保存修改' : '创建统计'}
            accent={accent}
            fullWidth
            onPress={submitForm}
          />
        }
      >
        <UIText variant="caption" tone="muted" style={styles.fieldLabel}>
          常用模板
        </UIText>
        <View style={styles.presetRow}>
          {STATISTIC_PRESETS.map((preset) => (
            <Pressable
              key={preset.name}
              accessibilityRole="button"
              onPress={() => applyPreset(preset)}
              style={({ pressed }) => [
                styles.presetChip,
                draftName === preset.name && { borderColor: accent, backgroundColor: `${accent}14` },
                pressed && { opacity: 0.7 }
              ]}
            >
              <UIText variant="caption" color={draftName === preset.name ? accent : palette.muted}>
                {preset.icon} {preset.name}
              </UIText>
            </Pressable>
          ))}
        </View>

        <View style={styles.field}>
          <FieldLabel label="名称" hint={`${STATISTIC_NAME_MAX_HINT} 字以内`} />
          <TextInput
            value={draftName}
            onChangeText={(next) => {
              setDraftName(next);
              setCreateError('');
            }}
            placeholder="如：饮水"
            placeholderTextColor={palette.faint}
            maxLength={12}
            style={styles.input}
          />
        </View>

        <View style={styles.twoColumn}>
          <View style={{ flex: 1 }}>
            <FieldLabel label="单位" hint="ml / 元 / 分钟" />
            <TextInput
              value={draftUnit}
              onChangeText={setDraftUnit}
              placeholder="次"
              placeholderTextColor={palette.faint}
              maxLength={4}
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1 }}>
            <FieldLabel label="每日目标" hint="大于 0" />
            <TextInput
              value={draftTarget}
              onChangeText={(next) => {
                setDraftTarget(next);
                setCreateError('');
              }}
              keyboardType="decimal-pad"
              placeholder="10"
              placeholderTextColor={palette.faint}
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.field}>
          <FieldLabel label="类型" />
          <Segmented
            options={STATISTIC_KINDS.map((item) => ({ key: item.key, label: item.label }))}
            value={draftKind}
            onChange={setDraftKind}
            accent={accent}
            compact
          />
          <UIText variant="caption" tone="faint" style={{ marginTop: 7 }}>
            {STATISTIC_KINDS.find((item) => item.key === draftKind)?.hint ?? ''}
          </UIText>
        </View>

        <View style={styles.field}>
          <FieldLabel label="图标" />
          <IconChoiceGrid
            icons={STATISTIC_ICON_CHOICES}
            value={draftIcon}
            onChange={setDraftIcon}
            accent={accent}
          />
        </View>

        <Surface tone="soft" style={styles.kindNote}>
          <UIText variant="caption" tone="muted" style={{ lineHeight: 18 }}>
            统计只在「统计」页计算达标，不会出现在今日 check、日历 check 里。
          </UIText>
        </Surface>

        {createError ? (
          <UIText variant="caption" color={palette.danger} style={{ marginTop: 10 }}>
            {createError}
          </UIText>
        ) : null}
      </Sheet>
    </PageScroll>
  );
}

function StatisticCard({
  statistic,
  today,
  accent,
  onPress
}: {
  statistic: Statistic;
  today: string;
  accent: string;
  onPress: () => void;
}): React.JSX.Element {
  const value = statisticValue(statistic, today);
  const met = statisticMet(statistic, today);
  const over = statistic.kind === 'daily-limit' && value > statistic.target;
  const progress = statisticProgress(statistic, today);
  const trend = statisticTrend(statistic, today, 7);
  const maxValue = Math.max(statistic.target, ...trend.map((point) => point.value), 1);
  const streak = statisticStreak(statistic, today);
  const barColor = met ? palette.success : over ? palette.danger : accent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`记录 ${statistic.name}`}
      onPress={onPress}
      style={({ pressed }) => [pressed && { opacity: 0.8 }]}
    >
      <Surface style={styles.card}>
        <View style={styles.cardHead}>
          <IconBadge icon={statistic.icon} accent={barColor} size={36} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <UIText variant="bodyStrong" numberOfLines={1}>
              {statistic.name}
            </UIText>
            <UIText variant="caption" tone="muted" numberOfLines={1} style={{ marginTop: 2 }}>
              {statisticKindLabel(statistic.kind)} ·{' '}
              {statistic.kind === 'daily-limit' ? '上限' : '目标'} {statistic.target} {statistic.unit}
            </UIText>
          </View>
          <View style={styles.valueBox}>
            <UIText variant="h2" color={barColor}>
              {Math.round(value)}
            </UIText>
            <UIText variant="caption" tone="muted">
              {statistic.unit}
            </UIText>
          </View>
        </View>

        <View style={{ marginTop: 10 }}>
          <ProgressBar ratio={progress} color={barColor} height={6} />
        </View>

        <View style={styles.trendRow}>
          {trend.map((point) => {
            const height = point.value > 0 ? Math.max(4, Math.round((point.value / maxValue) * 24)) : 3;
            return (
              <View key={point.day} style={styles.trendCell}>
                <View style={styles.trendTrack}>
                  <View
                    style={[
                      styles.trendBar,
                      {
                        height,
                        backgroundColor: point.met
                          ? palette.success
                          : point.recorded
                            ? `${accent}88`
                            : palette.line
                      }
                    ]}
                  />
                </View>
                <UIText variant="caption" tone="faint" style={styles.trendLabel}>
                  {point.label}
                </UIText>
              </View>
            );
          })}
        </View>

        <View style={styles.cardFoot}>
          <UIText variant="caption" color={met ? palette.success : palette.muted} style={{ fontWeight: '700' }}>
            {statisticStatusText(statistic, today)}
          </UIText>
          <UIText variant="caption" tone="faint">
            {streak > 0 ? `连续达标 ${streak} 天` : '还没有连续达标'}
            {statistic.kind === 'daily-limit' && statisticGap(statistic, today) > 0
              ? ` · 超出 ${Math.round(statisticGap(statistic, today))}`
              : ''}
          </UIText>
        </View>
      </Surface>
    </Pressable>
  );
}

const STATISTIC_NAME_MAX_HINT = 12;

const styles = StyleSheet.create({
  hero: { backgroundColor: palette.surfaceAlt, padding: 18 },
  heroText: { marginTop: 6, lineHeight: 19 },
  heroStats: { flexDirection: 'row', gap: 8, marginTop: 14 },
  emptyCard: { alignItems: 'center', paddingVertical: 28, marginTop: 18 },
  card: { marginBottom: 10 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  valueBox: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  trendRow: { flexDirection: 'row', gap: 4, marginTop: 10 },
  trendCell: { flex: 1, alignItems: 'center' },
  trendTrack: { height: 26, justifyContent: 'flex-end', width: '100%', alignItems: 'center' },
  trendBar: { width: '72%', borderRadius: 3, minHeight: 3 },
  trendLabel: { marginTop: 3, fontSize: 9, lineHeight: 12 },
  cardFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 10
  },
  footerHint: { marginTop: 18, marginBottom: 4, lineHeight: 17 },
  /* record sheet */
  recordInputRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginTop: 14,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
    paddingBottom: 6
  },
  recordInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '800',
    color: palette.ink,
    paddingVertical: 2
  },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  quickChip: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: palette.surfaceAlt
  },
  recordStatus: { marginTop: 12 },
  recordActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16
  },
  recordAction: { paddingVertical: 6, paddingHorizontal: 2 },
  /* create sheet */
  field: { marginTop: 16 },
  fieldLabel: { fontWeight: '700' },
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
  twoColumn: { flexDirection: 'row', gap: 10, marginTop: 16 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  presetChip: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: palette.surface
  },
  kindNote: { marginTop: 16 },
  /* misc */
  sectionGap: { marginTop: 22 }
});
