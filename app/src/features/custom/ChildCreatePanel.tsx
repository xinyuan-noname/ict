import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { CustomPlanApi } from '../../api/customPlanApi';
import type { CustomPlanMetric, CustomPlanState, CustomSkill } from '../../model/customPlan';
import { CUSTOM_PLAN_METRICS } from '../../model/customPlan';
import { AppButton, PageScroll, Surface, UIText } from '../../ui/primitives';
import { DateField } from '../../ui/DateField';
import { palette, radius, useTheme } from '../../ui/theme';

const API = new CustomPlanApi();

export interface ChildCreatePanelProps {
  plans: CustomPlanState[];
  parentId: string;
  mode: 'recurring' | 'deadline';
  parentDeadline?: string;
  onChangeParentDeadline?: (value: string) => void;
  authToken?: string;
  isGuest: boolean;
  onSelectParent: (id: string) => void;
  onCreate: (parentId: string, skill: CustomSkill) => void;
  onNeedLogin?: () => void;
  onCancel: () => void;
}

function buildSkill(
  name: string,
  unit: string,
  metric: CustomPlanMetric,
  seriesSeed?: CustomSkill['series']
): CustomSkill {
  const targetCount = metric === 'limit' ? 28 : metric === 'exceed' ? 10 : 1;
  const baseSeries = seriesSeed?.length
    ? seriesSeed
    : [
        {
            id: `series_${Date.now().toString(36)}`,
            name,
            desc: `完成 {need} ${unit}`,
            icon: '📌',
            start: 1,
            end: targetCount,
            steps: 1,
            pointsStart: 0,
            pointsEnd: 0
          }
      ];
  return {
    name,
    icon: metric === 'limit' ? '🧾' : metric === 'multi' ? '🔀' : metric === 'exceed' ? '📈' : '✅',
    unit,
    metric,
    series: baseSeries.map((series, index) => ({
      ...series,
      id: series.id || `series_${Date.now().toString(36)}_${index}`,
      desc: series.desc || `完成 {need} ${unit}`
    }))
  };
}

export function ChildCreatePanel({
  plans,
  parentId,
  mode,
  parentDeadline,
  onChangeParentDeadline,
  authToken,
  isGuest,
  onSelectParent,
  onCreate,
  onNeedLogin,
  onCancel
}: ChildCreatePanelProps): React.JSX.Element {
  const { feature } = useTheme();
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('次');
  const [metric, setMetric] = useState<CustomPlanMetric>('exceed');
  const [need, setNeed] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const createEmpty = (): void => {
    const title = name.trim();
    if (!title || !parentId) {
      return;
    }
    onCreate(parentId, buildSkill(title, unit.trim() || '次', metric));
  };

  const generate = async (): Promise<void> => {
    const title = name.trim();
    if (!title || !parentId) {
      return;
    }
    if (isGuest) {
      onNeedLogin?.();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await API.generate(
        authToken ?? '',
        need.trim() || `为「${title}」规划一个${metric === 'limit' ? '限额' : metric === 'exceed' ? '超过' : '完成'}型清单，单位是${unit.trim() || '次'}。`,
        mode
      );
      const generated = result.plan.skills[0];
      onCreate(
        parentId,
        buildSkill(title, unit.trim() || generated?.unit || '次', metric, generated?.series)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageScroll>
      <Surface>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <UIText variant="h2">{mode === 'deadline' ? '新建截止性二级清单' : '新建重复性二级清单'}</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
              先选一级清单，再选择类型并让 AI 规划条目。
            </UIText>
          </View>
          <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8}>
            <UIText variant="caption" tone="muted">取消</UIText>
          </Pressable>
        </View>

        <UIText variant="caption" tone="muted" style={styles.label}>放在哪个一级清单</UIText>
        <View style={styles.chips}>
          {plans.map((plan) => {
            const active = parentId === plan.plan.id;
            return (
              <Pressable
                key={plan.plan.id ?? plan.plan.title}
                accessibilityRole="button"
                onPress={() => onSelectParent(plan.plan.id ?? '')}
                style={[
                  styles.chip,
                  active && { borderColor: feature.custom.main, backgroundColor: feature.custom.tint }
                ]}
              >
                <UIText variant="caption" color={active ? feature.custom.deep : palette.muted}>
                  {plan.plan.title}
                </UIText>
              </Pressable>
            );
          })}
        </View>
        {plans.length === 0 ? (
          <UIText variant="caption" tone="faint" style={{ marginTop: 6 }}>
            还没有一级清单，请先创建一级清单。
          </UIText>
        ) : null}

        {mode === 'deadline' ? (
          <>
            <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 14 }]}>
              截止日期（与一级清单同步）
            </UIText>
            <DateField
              value={parentDeadline ?? ''}
              onChange={(value) => onChangeParentDeadline?.(value)}
              accent={feature.custom.main}
              placeholder="选择截止日期"
            />
          </>
        ) : null}

        <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 14 }]}>二级标题</UIText>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="例如：数学真题"
          placeholderTextColor={palette.faint}
          style={styles.input}
        />

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <View style={{ width: 96 }}>
            <UIText variant="caption" tone="muted" style={styles.label}>单位</UIText>
            <TextInput
              value={unit}
              onChangeText={setUnit}
              placeholder="次"
              placeholderTextColor={palette.faint}
              style={[styles.input, { textAlign: 'center' }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <UIText variant="caption" tone="muted" style={styles.label}>类型</UIText>
            <View style={styles.chips}>
              {CUSTOM_PLAN_METRICS.map((item) => {
                const active = metric === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    onPress={() => setMetric(item.key)}
                    style={[
                      styles.chip,
                      active && { borderColor: feature.custom.main, backgroundColor: feature.custom.tint }
                    ]}
                  >
                    <UIText variant="caption" color={active ? feature.custom.deep : palette.muted}>
                      {item.label}
                    </UIText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 14 }]}>AI 规划描述</UIText>
        <TextInput
          value={need}
          onChangeText={setNeed}
          multiline
          placeholder="例如：每天做 10 道真题，按章节拆分。"
          placeholderTextColor={palette.faint}
          style={[styles.input, styles.textarea]}
        />
        {error ? <UIText variant="caption" color={palette.danger} style={{ marginTop: 8 }}>{error}</UIText> : null}

        <AppButton
          label={busy ? '正在生成…' : 'AI 生成二级清单'}
          fullWidth
          accent={feature.custom.main}
          disabled={busy || !name.trim() || !parentId}
          onPress={() => void generate()}
          style={{ marginTop: 14 }}
        />
        <AppButton
          label="不用 AI，直接创建空白二级清单"
          variant="ghost"
          fullWidth
          accent={feature.custom.main}
          disabled={!name.trim() || !parentId}
          onPress={createEmpty}
          style={{ marginTop: 8 }}
        />
      </Surface>
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
  label: { fontWeight: '700', marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 11,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink
  },
  textarea: { minHeight: 92, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 6,
    backgroundColor: palette.surfaceAlt
  }
});
