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
  CustomTargetPeriod
} from '../../model/customPlan';
import { CUSTOM_PERIODS, CUSTOM_PLAN_METRICS, customPeriodLabel } from '../../model/customPlan';
import { AppButton, PageScroll, Surface, UIText } from '../../ui/primitives';
import { DateField } from '../../ui/DateField';
import { palette, radius, useTheme } from '../../ui/theme';
import { PlanQa } from './PlanQa';
import { PlanThinking } from './PlanThinking';
import { SeriesGuide } from './SeriesGuide';
import { buildFallbackQuestions, buildFallbackReasoning, reshapeSkillForMetric } from './planGuidance';

const API = new CustomPlanApi();
const MIN_THINKING_MS = 1500;

const THINKING_STEPS: PlanReasoningStep[] = [
  {
    key: 'goal',
    title: '理解目标',
    detail: '读取你的目标、周期和限制，先确认这是一件需要每天推进的事。'
  },
  {
    key: 'structure',
    title: '拆分清单',
    detail: '把大目标拆成 2–4 个可以独立记录的二级动作。'
  },
  {
    key: 'metric',
    title: '量化指标',
    detail: '为每个动作选择单位与阶段区间，让每次记录都能累加。'
  },
  {
    key: 'check',
    title: '可执行性检查',
    detail: '确认每个阶段当天都能完成一次，避免一开始目标过高。'
  }
];

const NEED_PRESETS: { label: string; title: string; need: string }[] = [
  {
    label: '考研备考',
    title: '考研',
    need: '我想用 3 个月准备考研，每天学数学、英语和政治，帮我拆成可记录的清单和阶段。'
  },
  {
    label: '英语口语',
    title: '英语口语',
    need: '我想用 6 周提升英语口语，每天练习 30 分钟，帮我拆成可记录的清单。'
  },
  {
    label: '健身减脂',
    title: '健身',
    need: '我想用 2 个月健身减脂，训练和饮食都要每天记录，帮我拆成清单和阶段。'
  },
  {
    label: '阅读习惯',
    title: '阅读',
    need: '我想养成每天阅读的习惯，每天读 20 页并做笔记，帮我拆成清单和阶段。'
  }
];

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createLifeDemoPlan(): CustomPlan {
  const deadline = new Date();
  deadline.setDate(deadline.getDate() + 30);
  const deadlineText = deadline.toISOString().slice(0, 10);
  const guide = (object: string, method: string, actions: string[], verify: string) => ({
    object,
    method,
    actions,
    verify
  });
  return {
    title: '生活',
    icon: '🏡',
    description: '复刻旧版生活清单：喝水 / 服药 / 运动 / 花销 / 英语',
    period: 'day',
    metric: 'completion',
    deadline: deadlineText,
    skills: [
      {
        name: '喝水',
        icon: '💧',
        unit: 'ml',
        metric: 'completion',
        period: 'day',
        quotas: { day: 2700, week: 18900, month: 81000, quarter: 243000 },
        series: [
          {
            id: 'life_water',
            name: '喝水',
            desc: '累计喝到 {need} ml',
            icon: '💧',
            start: 1,
            end: 81000,
            steps: 1,
            pointsStart: 10,
            pointsEnd: 10,
            ...guide('白水 / 淡茶', '少量多次，不要一次灌完', ['倒一杯水', '记录毫升数', '睡前补足差额'], '当天达到 2700 ml')
          }
        ]
      },
      {
        name: '服药',
        icon: '💊',
        unit: '次',
        metric: 'completion',
        period: 'day',
        series: ['早', '中', '晚'].map((slot, index) => ({
          id: `life_med_${index}`,
          name: `${slot}间服药`,
          desc: `完成 {need} 次${slot}间服药`,
          icon: '💊',
          start: 1,
          end: 1,
          steps: 1,
          pointsStart: 10,
          pointsEnd: 10,
          ...guide(`${slot}间药物`, '按医嘱剂量服用并打卡', ['核对药名和剂量', '服药', '记录完成时间'], '按时完成本次服药')
        }))
      },
      {
        name: '运动',
        icon: '🏃',
        unit: '次',
        metric: 'completion',
        period: 'day',
        series: ['步行', '骑行', '跑步'].map((form, index) => ({
          id: `life_sport_${index}`,
          name: form,
          desc: `完成 {need} 次${form}`,
          icon: index === 0 ? '🚶' : index === 1 ? '🚴' : '🏃',
          start: 1,
          end: 1,
          steps: 1,
          pointsStart: 10,
          pointsEnd: 10,
          ...guide(form, '先热身，再按计划完成运动量', ['热身 5 分钟', `完成 1 次${form}`, '拉伸并记录'], '完成本次运动并记录')
        }))
      },
      {
        name: '花销',
        icon: '💰',
        unit: '元',
        metric: 'limit',
        period: 'day',
        series: [
          {
            id: 'life_expense',
            name: '花销',
            desc: '控制在 {need} 元以内',
            icon: '💰',
            start: 1,
            end: 28,
            steps: 1,
            pointsStart: 10,
            pointsEnd: 10,
            ...guide('今天的日常开销', '每笔支出后记录，接近上限就停止', ['记录本次支出', '累计对比上限', '接近 28 元时停止'], '当天累计不超过 28 元')
          }
        ]
      },
      {
        name: '英语',
        icon: '📖',
        unit: '词',
        metric: 'completion',
        period: 'day',
        quotas: { day: 300, week: 2100, month: 9000, quarter: 27000 },
        series: [
          {
            id: 'life_english',
            name: '英语',
            desc: '累计学习 {need} 词',
            icon: '📖',
            start: 1,
            end: 9000,
            steps: 1,
            pointsStart: 10,
            pointsEnd: 10,
            ...guide('考研英语词汇', '先过新词，再复习旧词，最后做阅读', ['背 60 个新词', '复习 120 个旧词', '做 1 篇阅读'], '当天完成 300 词')
          }
        ]
      }
    ]
  };
}

async function waitForThinking(startedAt: number): Promise<void> {
  const remaining = MIN_THINKING_MS - (Date.now() - startedAt);
  if (remaining > 0) {
    await wait(remaining);
  }
}

export interface RootCreatePanelProps {
  authToken?: string;
  isGuest: boolean;
  onNeedLogin?: () => void;
  onCreate: (plan: CustomPlan) => void;
  onCancel: () => void;
}

export function RootCreatePanel({
  authToken,
  isGuest,
  onNeedLogin,
  onCreate,
  onCancel
}: RootCreatePanelProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const [title, setTitle] = useState('');
  const [need, setNeed] = useState('');
  const [deadline, setDeadline] = useState('');
  const [period, setPeriod] = useState<CustomTargetPeriod>('day');
  const [planMetric, setPlanMetric] = useState<CustomPlanMetric>('completion');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<CustomPlan | null>(null);
  const [reasoning, setReasoning] = useState<PlanReasoningStep[]>([]);
  const [questions, setQuestions] = useState<PlanQuestion[]>([]);
  const [skillMetrics, setSkillMetrics] = useState<Record<string, CustomPlanMetric>>({});
  const [qaAnswers, setQaAnswers] = useState<Record<string, string>>({});
  const [qaApplied, setQaApplied] = useState(false);
  const [qaBusy, setQaBusy] = useState(false);
  const [qaError, setQaError] = useState('');
  const [thinkingIndex, setThinkingIndex] = useState(0);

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
    const name = title.trim();
    if (!name) {
      return;
    }
    onCreate({
      title: name,
      icon: '📋',
      description: '清单',
      period,
      deadline: deadline.trim() || undefined,
      metric: planMetric,
      skills: []
    });
  };

  const generate = async (): Promise<void> => {
    const name = title.trim();
    if (!name) {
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
      const description = need.trim() || `围绕「${name}」制定一份可执行的清单规划。`;
      const startedAt = Date.now();
      const result = await API.generate(
        authToken ?? '',
        description,
        {
          scope: 'root',
          metric: planMetric,
          period,
          deadline: deadline.trim() || undefined
        }
      );
      await waitForThinking(startedAt);
      const fallbackMetric = planMetric;
      const nextMetrics: Record<string, CustomPlanMetric> = {};
      for (const skill of result.plan.skills) {
        nextMetrics[skill.name] = skill.metric ?? fallbackMetric;
      }
      const nextPlan: CustomPlan = {
        ...result.plan,
        title: name,
        icon: '📋',
        description: need.trim() || result.plan.description,
        period,
        metric: nextMetrics[result.plan.skills[0]?.name ?? ''] ?? fallbackMetric,
        deadline: deadline.trim() || result.plan.deadline,
        skills: result.plan.skills.map((skill) => {
          const metric = nextMetrics[skill.name] ?? fallbackMetric;
          return { ...reshapeSkillForMetric({ ...skill, metric }, metric), period };
        })
      };
      setSkillMetrics(nextMetrics);
      setPreview(nextPlan);
      setReasoning(
        result.reasoning.length > 0
          ? result.reasoning
          : buildFallbackReasoning(nextPlan, description)
      );
      setQuestions(
        result.questions.length > 0
          ? result.questions
          : buildFallbackQuestions(result.plan.skills[0]?.name)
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

  const changeSkillMetric = (skillName: string, next: CustomPlanMetric): void => {
    setSkillMetrics((prev) => ({ ...prev, [skillName]: next }));
    setPreview((prev) =>
      prev
        ? {
            ...prev,
            skills: prev.skills.map((skill) =>
              skill.name === skillName ? reshapeSkillForMetric(skill, next) : skill
            )
          }
        : prev
    );
  };

  const refine = async (): Promise<void> => {
    if (!preview || !authToken || qaBusy) {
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
      const description = need.trim() || `围绕「${preview.title}」制定一份可执行的清单规划。`;
      const startedAt = Date.now();
      const result = await API.generate(
        authToken,
        description,
        { scope: 'root', answers, basePlan: preview, period, deadline: deadline.trim() || preview.deadline }
      );
      await waitForThinking(startedAt);
      const fallbackMetric = planMetric;
      const nextMetrics: Record<string, CustomPlanMetric> = {};
      for (const skill of result.plan.skills) {
        nextMetrics[skill.name] =
          skillMetrics[skill.name] ?? skill.metric ?? preview.metric ?? fallbackMetric;
      }
      const nextPlan: CustomPlan = {
        ...result.plan,
        title: preview.title,
        icon: preview.icon || '📋',
        description: result.plan.description || preview.description,
        period,
        metric: nextMetrics[result.plan.skills[0]?.name ?? ''] ?? fallbackMetric,
        deadline: deadline.trim() || result.plan.deadline,
        skills: result.plan.skills.map((skill) => {
          const metric = nextMetrics[skill.name] ?? fallbackMetric;
          return { ...reshapeSkillForMetric({ ...skill, metric }, metric), period };
        })
      };
      setSkillMetrics(nextMetrics);
      setPreview(nextPlan);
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
    setReasoning([]);
    setQuestions([]);
    setSkillMetrics({});
    setQaAnswers({});
    setQaApplied(false);
    setQaError('');
  };

  if (busy) {
    return (
      <PageScroll>
        <PlanThinking
          steps={THINKING_STEPS}
          accent={accent}
          loading
          activeIndex={thinkingIndex}
          title="AI 正在思考这份清单"
          subtitle="理解目标 → 拆分清单 → 量化指标 → 可执行性检查"
        />
        <Surface tone="soft">
          <UIText variant="caption" tone="muted" align="center" style={{ lineHeight: 19 }}>
            {need.trim() ? `正在拆解：${need.trim()}` : `正在围绕「${title.trim()}」设计规划…`}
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
          title="AI 的清单思路"
          subtitle="这是生成这份清单时采用的规划步骤，你可以据此判断哪里需要调整。"
        />

        <Surface>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <UIText variant="h2">AI 生成预览</UIText>
              <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
                确认后才会真正创建；可以先回答几个问题，让阶段目标更贴合你。
              </UIText>
            </View>
            <Pressable accessibilityRole="button" onPress={resetPreview} hitSlop={8}>
              <UIText variant="caption" tone="muted">返回修改</UIText>
            </Pressable>
          </View>
          <Surface tone="soft">
            <UIText variant="bodyStrong">{preview.title}</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 4 }}>
              周期 {customPeriodLabel(preview.period)}
              {preview.deadline ? ` · 截止 ${preview.deadline}` : ' · 未设截止日期'}
            </UIText>
            <UIText variant="small" style={{ marginTop: 6 }}>{preview.description}</UIText>
          </Surface>
        </Surface>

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
          <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 0 }]}>
            二级清单草稿 · {preview.skills.length} 个
          </UIText>
          {preview.skills.map((skill) => {
            const series = skill.series[0];
            const metricKey = skillMetrics[skill.name] ?? skill.metric ?? planMetric;
            return (
              <View key={skill.name} style={styles.previewRow}>
                <UIText variant="body" style={{ width: 24 }}>{skill.icon}</UIText>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <UIText variant="bodyStrong">{skill.name}</UIText>
                  <UIText variant="caption" tone="muted">
                    {skill.series.length} 个条目 · 单位 {skill.unit}
                    {series ? ` · 阶段 ${series.start}→${series.end}` : ''}
                  </UIText>
                  <SeriesGuide series={series} accent={accent} compact />
                  <View style={styles.metricChips}>
                    {CUSTOM_PLAN_METRICS.map((item) => {
                      const active = metricKey === item.key;
                      return (
                        <Pressable
                          key={item.key}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => changeSkillMetric(skill.name, item.key)}
                          style={[
                            styles.metricChip,
                            active && { borderColor: accent, backgroundColor: `${accent}14` }
                          ]}
                        >
                          <UIText
                            variant="caption"
                            color={active ? accent : palette.muted}
                            style={{ fontWeight: active ? '700' : '500' }}
                          >
                            {item.label}
                          </UIText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </View>
            );
          })}
          <AppButton
            label="确认创建"
            fullWidth
            accent={accent}
            onPress={() => {
              const fallbackMetric = planMetric;
              const metrics = preview.skills.map(
                (skill) => skillMetrics[skill.name] ?? skill.metric ?? fallbackMetric
              );
              onCreate({
                ...preview,
                period,
                deadline: deadline.trim() || preview.deadline,
                metric: metrics[0] ?? preview.metric ?? fallbackMetric,
                skills: preview.skills.map((skill, index) => ({
                  ...skill,
                  metric: metrics[index] ?? fallbackMetric,
                  period
                }))
              });
            }}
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
            <UIText variant="h2">新建清单</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
              所有清单统一模板；二级清单再选择完成 / 限额。
            </UIText>
          </View>
          <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8}>
            <UIText variant="caption" tone="muted">取消</UIText>
          </Pressable>
        </View>

        <UIText variant="caption" tone="muted" style={styles.label}>一级标题</UIText>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="例如：考研、健身、读书"
          placeholderTextColor={palette.faint}
          style={styles.input}
        />

        <View style={[styles.labelRow, { marginTop: 14 }]}>
          <UIText variant="caption" tone="muted" style={styles.label}>检查周期</UIText>
          <UIText variant="caption" tone="faint">按天 / 按周 / 按月</UIText>
        </View>
        <View style={styles.metricChips}>
          {CUSTOM_PERIODS.map((item) => {
            const active = period === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setPeriod(item.key)}
                style={[
                  styles.metricChip,
                  active && { borderColor: accent, backgroundColor: `${accent}14` }
                ]}
              >
                <UIText
                  variant="caption"
                  color={active ? accent : palette.muted}
                  style={{ fontWeight: active ? '700' : '500' }}
                >
                  {item.label}
                </UIText>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.labelRow, { marginTop: 14 }]}>
          <UIText variant="caption" tone="muted" style={styles.label}>截止日期（可选）</UIText>
          {deadline ? (
            <Pressable accessibilityRole="button" onPress={() => setDeadline('')} hitSlop={6}>
              <UIText variant="caption" tone="muted">清除</UIText>
            </Pressable>
          ) : null}
        </View>
        <DateField
          value={deadline}
          onChange={setDeadline}
          accent={accent}
          placeholder="不设截止日期也可以"
        />

        <View style={[styles.labelRow, { marginTop: 14 }]}>
          <UIText variant="caption" tone="muted" style={styles.label}>按什么类型规划</UIText>
          <UIText variant="caption" tone="faint">创建后仍可单独调整</UIText>
        </View>
        <View style={styles.metricChips}>
          {CUSTOM_PLAN_METRICS.map((item) => {
            const active = planMetric === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setPlanMetric(item.key)}
                style={[
                  styles.metricChip,
                  active && { borderColor: accent, backgroundColor: `${accent}14` }
                ]}
              >
                <UIText
                  variant="caption"
                  color={active ? accent : palette.muted}
                  style={{ fontWeight: active ? '700' : '500' }}
                >
                  {item.label}
                </UIText>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.labelRow}>
          <UIText variant="caption" tone="muted" style={styles.label}>AI 规划描述</UIText>
          <UIText variant="caption" tone="faint">可先试一个示例</UIText>
        </View>
        <TextInput
          value={need}
          onChangeText={setNeed}
          multiline
          placeholder="例如：用 3 个月准备考研，每天安排数学、英语和政治。"
          placeholderTextColor={palette.faint}
          style={[styles.input, styles.textarea]}
        />
        <View style={styles.presets}>
          {NEED_PRESETS.map((preset) => (
            <Pressable
              key={preset.label}
              accessibilityRole="button"
              onPress={() => {
                setNeed(preset.need);
                if (!title.trim()) {
                  setTitle(preset.title);
                }
                setError('');
              }}
              style={styles.preset}
            >
              <UIText variant="caption" color={accent} style={{ fontWeight: '700' }}>
                {preset.label}
              </UIText>
            </Pressable>
          ))}
        </View>
        <UIText variant="caption" tone="faint" style={{ marginTop: 6 }}>
          AI 会先生成规划思路，再给出二级清单草稿；你还可以通过问答继续校准。
        </UIText>
        {error ? <UIText variant="caption" color={palette.danger} style={{ marginTop: 8 }}>{error}</UIText> : null}

        <AppButton
          label={busy ? '正在规划…' : 'AI 生成清单'}
          fullWidth
          accent={accent}
          disabled={busy || !title.trim()}
          onPress={() => void generate()}
          style={{ marginTop: 14 }}
        />
        <AppButton
          label="不用 AI，先建空清单"
          variant="ghost"
          fullWidth
          accent={accent}
          disabled={!title.trim()}
          onPress={createEmpty}
          style={{ marginTop: 8 }}
        />
        <AppButton
          label="复刻生活清单模板（喝水 / 服药 / 运动 / 花销 / 英语）"
          variant="ghost"
          fullWidth
          accent={accent}
          onPress={() => onCreate(createLifeDemoPlan())}
          style={{ marginTop: 8 }}
        />
      </Surface>
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 14
  },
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
  textarea: { minHeight: 104, textAlignVertical: 'top' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 9 },
  preset: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    backgroundColor: palette.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  metricChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 },
  metricChip: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: palette.surfaceAlt
  }
});
