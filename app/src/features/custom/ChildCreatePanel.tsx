import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  CustomPlanApi,
  type PlanAnswer,
  type PlanQuestion,
  type PlanReasoningStep
} from '../../api/customPlanApi';
import type {
  CustomPlan,
  CustomPlanMetric,
  CustomPlanState,
  CustomSkill,
  CustomTargetPeriod
} from '../../model/customPlan';
import {
  CUSTOM_PERIODS,
  CUSTOM_PLAN_METRICS,
  customPeriodLabel
} from '../../model/customPlan';
import { AppButton, PageScroll, Surface, UIText } from '../../ui/primitives';
import { palette, radius, useTheme } from '../../ui/theme';
import { PlanQa } from './PlanQa';
import { PlanThinking } from './PlanThinking';
import { SeriesGuide } from './SeriesGuide';
import { buildFallbackQuestions, buildFallbackReasoning } from './planGuidance';

const API = new CustomPlanApi();
const MIN_THINKING_MS = 1500;

const CHILD_THINKING_STEPS: PlanReasoningStep[] = [
  {
    key: 'goal',
    title: '理解这个二级清单',
    detail: '读取标题、单位和类型，确认它只记录一种动作。'
  },
  {
    key: 'measure',
    title: '量化记录方式',
    detail: '把动作换算成可累加的数值，例如做 1 题、读 1 页、完成 1 次。'
  },
  {
    key: 'stage',
    title: '设计阶段目标',
    detail: '设置起点、终点和阶段数，让目标逐步提高。'
  },
  {
    key: 'check',
    title: '强度检查',
    detail: '确认每个阶段当天可以完成，避免一开始就过重。'
  }
];

const CHILD_PRESETS: { label: string; name: string; unit: string; metric: CustomPlanMetric }[] = [
  { label: '数学真题', name: '数学真题', unit: '题', metric: 'exceed' },
  { label: '英语阅读', name: '英语阅读', unit: '篇', metric: 'exceed' },
  { label: '单词打卡', name: '单词打卡', unit: '个', metric: 'exceed' },
  { label: '健身训练', name: '健身训练', unit: '次', metric: 'completion' }
];

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForThinking(startedAt: number): Promise<void> {
  const remaining = MIN_THINKING_MS - (Date.now() - startedAt);
  if (remaining > 0) {
    await wait(remaining);
  }
}

export interface ChildCreatePanelProps {
  plans: CustomPlanState[];
  parentId: string;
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
  period: CustomTargetPeriod,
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
    period,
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
  authToken,
  isGuest,
  onSelectParent,
  onCreate,
  onNeedLogin,
  onCancel
}: ChildCreatePanelProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const parentPlan = plans.find((plan) => plan.plan.id === parentId)?.plan;
  const parentTitle = parentPlan?.title ?? '一级清单';
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('次');
  const [metric, setMetric] = useState<CustomPlanMetric>('exceed');
  const [period, setPeriod] = useState<CustomTargetPeriod>(parentPlan?.period ?? 'day');
  const [need, setNeed] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<CustomSkill | null>(null);
  const [sourcePlan, setSourcePlan] = useState<CustomPlan | null>(null);
  const [reasoning, setReasoning] = useState<PlanReasoningStep[]>([]);
  const [questions, setQuestions] = useState<PlanQuestion[]>([]);
  const [qaAnswers, setQaAnswers] = useState<Record<string, string>>({});
  const [qaApplied, setQaApplied] = useState(false);
  const [qaBusy, setQaBusy] = useState(false);
  const [qaError, setQaError] = useState('');
  const [thinkingIndex, setThinkingIndex] = useState(0);

  useEffect(() => {
    setPeriod(parentPlan?.period ?? 'day');
  }, [parentId, parentPlan?.period]);

  useEffect(() => {
    if (!busy && !qaBusy) {
      return;
    }
    setThinkingIndex(0);
    const timers = [360, 720, 1080].map((delay, index) =>
      setTimeout(() => setThinkingIndex(index + 1), delay)
    );
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [busy, qaBusy]);

  const createEmpty = (): void => {
    const title = name.trim();
    if (!title || !parentId) {
      return;
    }
    onCreate(parentId, buildSkill(title, unit.trim() || '次', metric, period));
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
    setQaApplied(false);
    setQaError('');
    try {
      const description =
        need.trim() ||
        `为「${title}」规划一个${metric === 'limit' ? '限额' : metric === 'exceed' ? '超过' : '完成'}型清单，单位是${unit.trim() || '次'}。`;
      const startedAt = Date.now();
      const result = await API.generate(
        authToken ?? '',
        description,
        {
          scope: 'skill',
          skillName: title,
          unit: unit.trim() || '次',
          metric,
          period
        }
      );
      await waitForThinking(startedAt);
      const generated = result.plan.skills[0];
      const nextSkill = buildSkill(
        title,
        unit.trim() || generated?.unit || '次',
        metric,
        period,
        generated?.series
      );
      const nextPlan: CustomPlan = {
        ...result.plan,
        title: parentTitle,
        icon: '📋',
        description,
        period,
        skills: [nextSkill]
      };
      setPreview(nextSkill);
      setSourcePlan(nextPlan);
      setReasoning(
        result.reasoning.length > 0
          ? result.reasoning
          : buildFallbackReasoning(nextPlan, description)
      );
      setQuestions(
        result.questions.length > 0 ? result.questions : buildFallbackQuestions(title)
      );
      setQaAnswers({});
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const selectAnswer = (questionId: string, optionKey: string): void => {
    setQaAnswers((prev) => ({ ...prev, [questionId]: optionKey }));
    setQaError('');
  };

  const refine = async (): Promise<void> => {
    if (!preview || !sourcePlan || !authToken || qaBusy) {
      return;
    }
    const answers: PlanAnswer[] = questions.flatMap((question) => {
      const key = qaAnswers[question.id];
      const option = question.options.find((item) => item.key === key);
      return key && option ? [{ id: question.id, key, label: option.label }] : [];
    });
    if (answers.length !== questions.length) {
      return;
    }
    setQaBusy(true);
    setQaError('');
    try {
      const description =
        need.trim() ||
        `为「${preview.name}」规划一个${metric === 'limit' ? '限额' : metric === 'exceed' ? '超过' : '完成'}型清单，单位是${preview.unit}。`;
      const startedAt = Date.now();
      const result = await API.generate(
        authToken,
        description,
        {
          scope: 'skill',
          skillName: preview.name,
          unit: preview.unit,
          metric: preview.metric ?? metric,
          period,
          answers,
          basePlan: sourcePlan
        }
      );
      await waitForThinking(startedAt);
      const generated = result.plan.skills[0];
      const nextSkill = buildSkill(
        preview.name,
        preview.unit,
        preview.metric ?? metric,
        period,
        generated?.series
      );
      const nextPlan: CustomPlan = { ...sourcePlan, period, skills: [nextSkill] };
      setPreview(nextSkill);
      setSourcePlan(nextPlan);
      setReasoning(
        result.reasoning.length > 0
          ? result.reasoning
          : buildFallbackReasoning(nextPlan, description, answers)
      );
      if (result.questions.length > 0) {
        setQuestions(result.questions);
      }
      setQaApplied(true);
    } catch (err) {
      setQaError(err instanceof Error ? err.message : '校准失败，请稍后重试');
    } finally {
      setQaBusy(false);
    }
  };

  const resetPreview = (): void => {
    setPreview(null);
    setSourcePlan(null);
    setReasoning([]);
    setQuestions([]);
    setQaAnswers({});
    setQaApplied(false);
    setQaError('');
  };

  if (busy) {
    return (
      <PageScroll>
        <PlanThinking
          steps={CHILD_THINKING_STEPS}
          accent={accent}
          loading
          activeIndex={thinkingIndex}
          title="AI 正在设计这个二级清单"
          subtitle="理解动作 → 量化单位 → 设计阶段 → 强度检查"
        />
        <Surface tone="soft">
          <UIText variant="caption" tone="muted" align="center" style={{ lineHeight: 19 }}>
            {need.trim() ? `正在拆解：${need.trim()}` : `正在围绕「${name.trim()}」设计条目…`}
          </UIText>
        </Surface>
      </PageScroll>
    );
  }

  if (preview) {
    return (
      <PageScroll>
        <PlanThinking
          steps={reasoning}
          accent={accent}
          title="AI 的二级清单思路"
          subtitle="这是生成这个二级清单时采用的规划步骤，可以继续用问答校准强度。"
        />

        <PlanQa
          questions={questions}
          answers={qaAnswers}
          accent={accent}
          busy={qaBusy}
          applied={qaApplied}
          error={qaError}
          onSelect={selectAnswer}
          onSubmit={() => void refine()}
          onReset={() => setQaApplied(false)}
        />

        <Surface>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <UIText variant="h2">AI 生成预览</UIText>
              <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
                确认后才会添加到「{parentTitle}」。
              </UIText>
            </View>
            <Pressable accessibilityRole="button" onPress={resetPreview} hitSlop={8}>
              <UIText variant="caption" tone="muted">返回修改</UIText>
            </Pressable>
          </View>
          <Surface tone="soft">
            <UIText variant="bodyStrong">{preview.name}</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 4 }}>
              {preview.metric === 'exceed'
                ? '超过型'
                : preview.metric === 'limit'
                  ? '限额型'
                  : preview.metric === 'multi'
                    ? '多形式完成型'
                    : '单一完成型'}
              {' · '}单位 {preview.unit} · 周期 {customPeriodLabel(preview.period)}
            </UIText>
          </Surface>
          <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 14 }]}>
            条目 · {preview.series.length} 个
          </UIText>
          {preview.series.map((series) => (
            <View key={series.id} style={styles.previewRow}>
              <UIText variant="body" style={{ width: 24 }}>{series.icon}</UIText>
              <View style={{ flex: 1 }}>
                <UIText variant="bodyStrong">{series.name}</UIText>
                <UIText variant="caption" tone="muted">
                  {series.desc.replace('{need}', String(series.end))}
                </UIText>
                <UIText variant="caption" tone="faint" style={{ marginTop: 2 }}>
                  阶段 {series.start}→{series.end} {preview.unit} · {series.steps} 档
                </UIText>
                <SeriesGuide series={series} accent={accent} compact />
              </View>
            </View>
          ))}
          <AppButton
            label="确认添加到一级清单"
            fullWidth
            accent={accent}
            onPress={() => onCreate(parentId, preview)}
            style={{ marginTop: 16 }}
          />
          <AppButton
            label="重新生成"
            variant="ghost"
            fullWidth
            accent={accent}
            onPress={resetPreview}
            style={{ marginTop: 8 }}
          />
        </Surface>
      </PageScroll>
    );
  }

  return (
    <PageScroll>
      <Surface>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <UIText variant="h2">新建二级清单</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
              先选一级清单，再选择类型、周期并让 AI 规划条目。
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

        <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 14 }]}>周期</UIText>
        <View style={styles.chips}>
          {CUSTOM_PERIODS.map((item) => {
            const active = period === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setPeriod(item.key)}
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

        <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 14 }]}>二级标题</UIText>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="例如：数学真题"
          placeholderTextColor={palette.faint}
          style={styles.input}
        />
        <View style={[styles.chips, { marginTop: 9 }]}>
          {CHILD_PRESETS.map((preset) => (
            <Pressable
              key={preset.label}
              accessibilityRole="button"
              onPress={() => {
                setName(preset.name);
                setUnit(preset.unit);
                setMetric(preset.metric);
                setError('');
              }}
              style={styles.chip}
            >
              <UIText variant="caption" color={accent} style={{ fontWeight: '700' }}>
                {preset.label}
              </UIText>
            </Pressable>
          ))}
        </View>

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
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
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
