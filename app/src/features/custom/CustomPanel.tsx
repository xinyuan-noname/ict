import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import {
  CustomPlanApi,
  type PlanAnswer,
  type PlanQuestion,
  type PlanReasoningStep
} from '../../api/customPlanApi';
import {
  buildStageMilestones,
  createCustomPlanState,
  customPeriodCount,
  customPeriodLabel,
  customPeriodTrend,
  customSkillQuota,
  customSkillItems,
  type CustomAchievementItem,
  type CustomPlan,
  type CustomPlanMetric,
  type CustomPlanState,
  type CustomSkill,
  type CustomSeries,
  type CustomTargetPeriod,
  CUSTOM_PERIODS,
  CUSTOM_PLAN_METRICS,
  customPlanMetricLabel
} from '../../model/customPlan';
import { businessToday } from '../../model/waterGoal';
import { buildTemplatePlan, CHECKLIST_TEMPLATES } from '../../model/customTemplates';
import { AchievementGrid, type AchievementItem } from '../../ui/AchievementGrid';
import { LineChart } from '../../components/LineChart';
import { ProgressRing } from '../../ui/ProgressRing';
import {
  AppButton,
  IconBadge,
  PageScroll,
  Pill,
  ProgressBar,
  SectionHeader,
  Segmented,
  StatTile,
  Surface,
  UIText
} from '../../ui/primitives';
import { palette, radius, shadow } from '../../ui/theme';
import { DateField } from '../../ui/DateField';
import { PlanThinking } from './PlanThinking';
import { PlanQa } from './PlanQa';
import { SeriesGuide } from './SeriesGuide';
import { metricPalette } from './metricStyle';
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
    detail: '把大目标拆成多个可以独立记录的二级动作。'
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

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForThinking(startedAt: number): Promise<void> {
  const remaining = MIN_THINKING_MS - (Date.now() - startedAt);
  if (remaining > 0) {
    await wait(remaining);
  }
}

export interface CustomPanelProps {
  tab: 'today' | 'stats' | 'achievements';
  state: CustomPlanState | null;
  onChangeState: (state: CustomPlanState) => void;
  skill: string;
  onChangeSkill: (skill: string) => void;
  authToken?: string;
  isGuest: boolean;
  onNeedLogin?: () => void;
  onOpenSettings?: () => void;
  startEditing?: boolean;
}

function toGridItems(items: CustomAchievementItem[]): AchievementItem[] {
  return items.map((item) => ({
    key: item.key,
    name: item.name,
    desc: item.desc,
    icon: item.icon,
    points: item.points,
    unlocked: item.progress >= item.need,
    progress: item.progress,
    need: item.need
  }));
}

function titleFromNeed(need: string): string {
  const keywords = ['考研', '考公', '英语', '健身', '减脂', '阅读', '写作', '编程', '数学', '跑步', '早起'];
  const matched = keywords.find((keyword) => need.includes(keyword));
  if (matched) {
    return matched;
  }
  const cleaned = need
    .replace(/^(我想|我要|帮我|请帮我|希望)/, '')
    .replace(/[，。,.!！?？].*$/, '')
    .trim();
  return cleaned.slice(0, 14) || '行动计划';
}

function MetricPicker({
  value,
  accent,
  onChange
}: {
  value: CustomPlanMetric;
  accent: string;
  onChange: (value: CustomPlanMetric) => void;
}): React.JSX.Element {
  return (
    <View style={styles.metricGrid}>
      {CUSTOM_PLAN_METRICS.map((item) => {
        const active = value === item.key;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(item.key)}
            style={[
              styles.metricCard,
              active && { borderColor: accent, backgroundColor: `${accent}12` }
            ]}
          >
            <UIText
              variant="small"
              color={active ? accent : palette.ink}
              style={{ fontWeight: '700' }}
            >
              {item.label}
            </UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 2 }}>
              {item.hint}
            </UIText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function CustomPanel({
  tab,
  state,
  onChangeState,
  skill,
  onChangeSkill,
  authToken,
  isGuest,
  onNeedLogin,
  onOpenSettings,
  startEditing
}: CustomPanelProps): React.JSX.Element {
  const [need, setNeed] = useState('');
  const [deadlineInput, setDeadlineInput] = useState('');
  const [metric, setMetric] = useState<CustomPlanMetric>(state?.plan.metric ?? 'completion');
  const [period, setPeriod] = useState<CustomTargetPeriod>(state?.plan.period ?? 'day');
  const [editingMeta, setEditingMeta] = useState(Boolean(startEditing));
  const [optimizeNeed, setOptimizeNeed] = useState('');
  const [optimizeBusy, setOptimizeBusy] = useState(false);
  const [optimizePreview, setOptimizePreview] = useState<CustomPlan | null>(null);
  const [optimizeError, setOptimizeError] = useState('');
  const [previewScope, setPreviewScope] = useState<'create' | 'root' | 'skill'>('create');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [editingPlan, setEditingPlan] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [deadlineDraft, setDeadlineDraft] = useState('');
  const [itemDrafts, setItemDrafts] = useState<Record<string, string>>({});
  const [newItemName, setNewItemName] = useState('');
  const [managingItems, setManagingItems] = useState(false);
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});
  const [statsPeriod, setStatsPeriod] = useState<CustomTargetPeriod>('week');
  const [customCount, setCustomCount] = useState('');

  const [previewPlan, setPreviewPlan] = useState<CustomPlan | null>(null);
  const [previewNeed, setPreviewNeed] = useState('');
  const [reasoning, setReasoning] = useState<PlanReasoningStep[]>([]);
  const [questions, setQuestions] = useState<PlanQuestion[]>([]);
  const [qaAnswers, setQaAnswers] = useState<Record<string, string>>({});
  const [qaApplied, setQaApplied] = useState(false);
  const [qaBusy, setQaBusy] = useState(false);
  const [qaError, setQaError] = useState('');
  const [thinkingIndex, setThinkingIndex] = useState(0);
  const [editingProgress, setEditingProgress] = useState(false);
  const [childName, setChildName] = useState('');
  const [childUnit, setChildUnit] = useState('次');
  const [childMetric, setChildMetric] = useState<CustomPlanMetric>('completion');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [targetDraft, setTargetDraft] = useState<Record<string, string>>({});

  const availableSkills = state?.plan.skills.filter((item) => item.enabled !== false) ?? [];
  const selectedSkill =
    availableSkills.find((item) => item.name === skill) ?? availableSkills[0];
  const rawMetric = selectedSkill?.metric ?? state?.plan.metric ?? metric;
  const selectedMetric =
    rawMetric === 'exceed' || rawMetric === 'multi' ? 'completion' : rawMetric;
  const color = metricPalette(selectedMetric);
  const items = state && selectedSkill ? customSkillItems(state, selectedSkill.name) : [];
  const today = businessToday();
  const periodKey =
    state?.periodsBySkill[selectedSkill?.name ?? ''] ??
    selectedSkill?.period ??
    state?.plan.period ??
    'day';
  const todayCount =
    state && selectedSkill
      ? customPeriodCount(state.dailyBySkill[selectedSkill.name], periodKey, today)
      : 0;
  const target =
    (state && selectedSkill ? state.targetsBySkill[selectedSkill.name] ?? 1 : 1);
  const total = items.length ? Math.max(...items.map((item) => item.progress)) : 0;
  const derivedTotalTarget = selectedSkill
    ? Math.max(0, ...selectedSkill.series.map((series) => series.end))
    : 0;
  const totalTarget =
    selectedSkill?.totalTarget === null
      ? 0
      : selectedSkill?.totalTarget ?? derivedTotalTarget;
  const hasTotalTarget = totalTarget > 0;
  const unlocked = items.filter((item) => item.progress >= item.need).length;
  const unit = selectedSkill?.unit ?? '次';
  const isCompletion = selectedMetric === 'completion';
  const isLimit = selectedMetric === 'limit';
  const heroCurrent = isCompletion ? unlocked : todayCount;
  const heroTarget = isCompletion ? Math.max(1, items.length) : target;
  const heroUnit = isCompletion ? '项' : unit;
  const heroRatio = Math.min(1, heroCurrent / Math.max(1, heroTarget));
  const heroStatus = isLimit
    ? todayCount <= target
      ? `额度内，还剩 ${target - todayCount} ${unit}`
      : `已超出 ${todayCount - target} ${unit}`
    : isCompletion
      ? `已完成 ${unlocked}/${items.length} 项`
      : `还差 ${Math.max(0, target - todayCount)} ${unit}`;
  const activeDaily = state?.dailyBySkill[selectedSkill?.name ?? ''] ?? {};
  const activeRecords = state?.recordsBySkill?.[selectedSkill?.name ?? ''] ?? [];
  const lastRecord = activeRecords[activeRecords.length - 1];
  const recentDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - (6 - index));
    const day = date.toISOString().slice(0, 10);
    return { day, value: activeDaily[day] ?? 0 };
  });
  const dailyStandard =
    (selectedSkill ? customSkillQuota(selectedSkill, 'day') : undefined) ?? target;
  const milestones = state ? buildStageMilestones(state, selectedSkill, today) : [];

  useEffect(() => {
    if (startEditing) {
      setEditingMeta(true);
    }
  }, [startEditing, state?.plan.id]);

  useEffect(() => {
    const nextDraft: Record<string, string> = {};
    const nextTarget: Record<string, string> = {};
    for (const item of items) {
      nextDraft[item.key] = String(item.progress);
      nextTarget[item.key] = String(item.need);
    }
    setDraft(nextDraft);
    setTargetDraft(nextTarget);
  }, [selectedSkill?.name, state?.itemProgress, state?.itemTargets]);

  useEffect(() => {
    if (!state) {
      return;
    }
    setTitleDraft(state.plan.title);
    setDeadlineDraft(state.plan.deadline ?? '');
    setMetric(state.plan.metric ?? 'completion');
    setPeriod(state.periodsBySkill[selectedSkill?.name ?? ''] ?? state.plan.period ?? 'day');
  }, [state?.plan.id, state?.plan.title, state?.plan.deadline, state?.plan.metric, selectedSkill?.name]);

  useEffect(() => {
    setEditingMeta(false);
  }, [selectedSkill?.name]);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const item of CUSTOM_PERIODS) {
      const value = selectedSkill?.quotas?.[item.key];
      next[item.key] = value && value > 0 ? String(value) : '';
    }
    setQuotaDrafts(next);
  }, [selectedSkill?.name, selectedSkill?.quotas]);

  useEffect(() => {
    const next: Record<string, string> = {};
    if (managingItems && selectedSkill) {
      for (const series of selectedSkill.series) {
        next[series.id] = series.name;
      }
    }
    setItemDrafts(next);
  }, [managingItems, selectedSkill?.name]);

  useEffect(() => {
    if (!generating && !qaBusy) {
      return;
    }
    setThinkingIndex(0);
    const timers = [360, 720, 1080].map((delay, index) =>
      setTimeout(() => setThinkingIndex(index + 1), delay)
    );
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [generating, qaBusy]);

  const update = (next: CustomPlanState): void => {
    onChangeState(next);
  };

  const generate = async (): Promise<void> => {
    if (!need.trim()) {
      setError('先描述一下你想坚持什么');
      return;
    }
    if (isGuest || !authToken) {
      setError('登录后才能使用 AI 生成清单');
      return;
    }
    if (deadlineInput.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(deadlineInput.trim())) {
      setError('截止日期格式应为 YYYY-MM-DD，或留空');
      return;
    }
    setGenerating(true);
    setError('');
    setQaApplied(false);
    setQaError('');
    try {
      const description = need.trim();
      const startedAt = Date.now();
      const result = await API.generate(
        authToken,
        description,
        {
          scope: 'root',
          metric,
          period,
          deadline: deadlineInput.trim() || undefined
        }
      );
      await waitForThinking(startedAt);
      const plan: CustomPlan = {
        ...result.plan,
        skills: result.plan.skills.map((skill) => ({ ...skill, metric, period })),
        title:
          !result.plan.title ||
          ['我的清单', '自定义', '自定义清单'].includes(result.plan.title.trim())
            ? titleFromNeed(need)
            : result.plan.title,
        period,
        metric,
        deadline: deadlineInput.trim() || result.plan.deadline
      };
      // 先进入可编辑预览，确认后才写入本地；避免 AI 泛化条目直接落库。
      setPreviewPlan(plan);
      setPreviewNeed(description);
      setReasoning(
        result.reasoning.length > 0
          ? result.reasoning
          : buildFallbackReasoning(plan, description)
      );
      setQuestions(
        result.questions.length > 0 ? result.questions : buildFallbackQuestions(plan.skills[0]?.name)
      );
      setQaAnswers({});
      setNeed('');
      setEditingPlan(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败，请稍后重试');
    } finally {
      setGenerating(false);
    }
  };

  const confirmPreview = (): void => {
    if (!previewPlan) {
      return;
    }
    if (state && previewScope !== 'create') {
      const nextPlan: CustomPlan =
        previewScope === 'skill' && selectedSkill
          ? {
              ...state.plan,
              skills: state.plan.skills.map((item) =>
                item.name === selectedSkill.name
                  ? {
                      ...(previewPlan.skills[0] ?? selectedSkill),
                      name: selectedSkill.name,
                      unit: previewPlan.skills[0]?.unit || selectedSkill.unit,
                      period,
                      enabled: selectedSkill.enabled
                    }
                  : item
              )
            }
          : {
              ...previewPlan,
              id: state.plan.id,
              period,
              deadline: previewPlan.deadline ?? state.plan.deadline,
              skills: previewPlan.skills.map((skill) => {
                const old = state.plan.skills.find((item) => item.name === skill.name);
                return {
                  ...skill,
                  unit: skill.unit.trim() || '次',
                  period,
                  enabled: old?.enabled,
                  quotas: old?.quotas
                };
              })
            };
      const rebuilt = createCustomPlanState(nextPlan);
      const itemProgress: Record<string, number> = {};
      const itemTargets: Record<string, number> = {};
      for (const key of Object.keys(rebuilt.itemProgress)) {
        itemProgress[key] = state.itemProgress[key] ?? 0;
        itemTargets[key] = state.itemTargets[key] ?? rebuilt.itemTargets[key] ?? 1;
      }
      const dailyBySkill = { ...rebuilt.dailyBySkill };
      const targetsBySkill = { ...rebuilt.targetsBySkill };
      const periodsBySkill = { ...rebuilt.periodsBySkill };
      for (const name of Object.keys(dailyBySkill)) {
        if (state.dailyBySkill[name]) {
          dailyBySkill[name] = state.dailyBySkill[name];
        }
        if (state.targetsBySkill[name] !== undefined) {
          targetsBySkill[name] = state.targetsBySkill[name];
        }
        if (state.periodsBySkill[name]) {
          periodsBySkill[name] = state.periodsBySkill[name];
        }
      }
      update({ ...rebuilt, itemProgress, itemTargets, dailyBySkill, targetsBySkill, periodsBySkill });
      setPreviewPlan(null);
      setPreviewNeed('');
      setPreviewScope('create');
      setEditingPlan(false);
      setReasoning([]);
      setQuestions([]);
      setQaAnswers({});
      setQaApplied(false);
      setQaError('');
      return;
    }
    const next = createCustomPlanState({
      ...previewPlan,
      period,
      deadline: previewPlan.deadline,
      skills: previewPlan.skills.map((skill) => ({
        ...skill,
        unit: skill.unit.trim() || '次',
        period
      }))
    });
    update(next);
    const first = previewPlan.skills[0]?.name;
    if (first) {
      onChangeSkill(first);
    }
    setPreviewPlan(null);
    setPreviewNeed('');
    setEditingPlan(false);
    setReasoning([]);
    setQuestions([]);
    setQaAnswers({});
    setQaApplied(false);
    setQaError('');
  };

  const selectQaAnswer = (questionId: string, optionKey: string): void => {
    setQaAnswers((prev) => ({ ...prev, [questionId]: optionKey }));
    setQaError('');
  };

  const refinePreview = async (): Promise<void> => {
    if (!previewPlan || !authToken || qaBusy) {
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
      const description = previewNeed || `围绕「${previewPlan.title}」制定一份可执行的清单规划。`;
      const startedAt = Date.now();
      const result = await API.generate(
        authToken,
        description,
        {
          scope: 'root',
          answers,
          basePlan: previewPlan,
          period,
          deadline: previewPlan.deadline ?? (deadlineInput.trim() || undefined)
        }
      );
      await waitForThinking(startedAt);
      const nextPlan: CustomPlan = {
        ...result.plan,
        title: previewPlan.title,
        icon: previewPlan.icon,
        metric: previewPlan.metric ?? metric,
        period,
        deadline: previewPlan.deadline ?? (deadlineInput.trim() || undefined),
        skills: result.plan.skills.map((skill) => ({
          ...skill,
          metric: previewPlan.metric ?? metric,
          period
        }))
      };
      setPreviewPlan(nextPlan);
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

  const editPreviewSkill = (index: number, name: string): void => {
    setPreviewPlan((prev) =>
      prev
        ? {
            ...prev,
            skills: prev.skills.map((skill, skillIndex) =>
              skillIndex === index
                ? { ...skill, name, series: skill.series.map((series) => ({ ...series, name })) }
                : skill
            )
          }
        : prev
    );
  };

  const editPreviewSeries = (skillIndex: number, seriesIndex: number, name: string): void => {
    setPreviewPlan((prev) =>
      prev
        ? {
            ...prev,
            skills: prev.skills.map((skill, index) =>
              index === skillIndex
                ? {
                    ...skill,
                    series: skill.series.map((series, itemIndex) =>
                      itemIndex === seriesIndex ? { ...series, name } : series
                    )
                  }
                : skill
            )
          }
        : prev
    );
  };

  const editPreviewSeriesDesc = (skillIndex: number, seriesIndex: number, desc: string): void => {
    setPreviewPlan((prev) =>
      prev
        ? {
            ...prev,
            skills: prev.skills.map((skill, index) =>
              index === skillIndex
                ? {
                    ...skill,
                    series: skill.series.map((series, itemIndex) =>
                      itemIndex === seriesIndex ? { ...series, desc } : series
                    )
                  }
                : skill
            )
          }
        : prev
    );
  };

  const editPreviewSkillIcon = (index: number, icon: string): void => {
    setPreviewPlan((prev) =>
      prev
        ? { ...prev, skills: prev.skills.map((skill, i) => (i === index ? { ...skill, icon } : skill)) }
        : prev
    );
  };

  const editPreviewSkillUnit = (index: number, unit: string): void => {
    setPreviewPlan((prev) =>
      prev
        ? { ...prev, skills: prev.skills.map((skill, i) => (i === index ? { ...skill, unit } : skill)) }
        : prev
    );
  };

  const removePreviewSkill = (index: number): void => {
    setPreviewPlan((prev) =>
      prev && prev.skills.length > 1
        ? { ...prev, skills: prev.skills.filter((_, i) => i !== index) }
        : prev
    );
  };

  const removePreviewSeries = (skillIndex: number, seriesIndex: number): void => {
    setPreviewPlan((prev) =>
      prev
        ? {
            ...prev,
            skills: prev.skills.map((skill, index) =>
              index === skillIndex && skill.series.length > 1
                ? { ...skill, series: skill.series.filter((_, i) => i !== seriesIndex) }
                : skill
            )
          }
        : prev
    );
  };

  const addPreviewSeries = (skillIndex: number): void => {
    setPreviewPlan((prev) =>
      prev
        ? {
            ...prev,
            skills: prev.skills.map((skill, index) =>
              index === skillIndex
                ? {
                    ...skill,
                    series: [
                      ...skill.series,
                      {
                        id: `manual_${Date.now().toString(36)}`,
                        name: '新条目',
                        desc: '手动添加的条目',
                        icon: skill.icon,
                        start: 1,
                        end: 1,
                        steps: 1,
                        pointsStart: 0,
                        pointsEnd: 0
                      }
                    ]
                  }
                : skill
            )
          }
        : prev
    );
  };

  const addRecord = (count: number): void => {
    if (!state || !selectedSkill) {
      return;
    }
    const todayRaw = state.dailyBySkill[selectedSkill.name]?.[today] ?? 0;
    const next: CustomPlanState = {
      ...state,
      dailyBySkill: {
        ...state.dailyBySkill,
        [selectedSkill.name]: {
          ...(state.dailyBySkill[selectedSkill.name] ?? {}),
          [today]: todayRaw + count
        }
      },
      itemProgress: { ...state.itemProgress }
    };
    const record = {
      id: `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      skill: selectedSkill.name,
      day: today,
      count,
      at: new Date().toISOString()
    };
    next.recordsBySkill = {
      ...(state.recordsBySkill ?? {}),
      [selectedSkill.name]: [...(state.recordsBySkill?.[selectedSkill.name] ?? []), record]
    };
    const firstSeries = selectedSkill.series[0];
    if (firstSeries) {
      const keys = customSkillItems(state, selectedSkill.name)
        .filter((item) => item.key.startsWith(`${firstSeries.id}_`))
        .map((item) => item.key);
      for (const key of keys) {
        next.itemProgress[key] = (next.itemProgress[key] ?? 0) + count;
      }
    }
    update(next);
  };

  const undoLastRecord = (): void => {
    if (!state || !selectedSkill) {
      return;
    }
    const records = state.recordsBySkill?.[selectedSkill.name] ?? [];
    const last = records[records.length - 1];
    if (!last) {
      return;
    }
    const dayValue = state.dailyBySkill[selectedSkill.name]?.[last.day] ?? 0;
    const itemProgress = { ...state.itemProgress };
    const firstSeries = selectedSkill.series[0];
    if (firstSeries) {
      const keys = customSkillItems(state, selectedSkill.name)
        .filter((item) => item.key.startsWith(`${firstSeries.id}_`))
        .map((item) => item.key);
      for (const key of keys) {
        itemProgress[key] = Math.max(0, (itemProgress[key] ?? 0) - last.count);
      }
    }
    update({
      ...state,
      dailyBySkill: {
        ...state.dailyBySkill,
        [selectedSkill.name]: {
          ...(state.dailyBySkill[selectedSkill.name] ?? {}),
          [last.day]: Math.max(0, dayValue - last.count)
        }
      },
      itemProgress,
      recordsBySkill: {
        ...(state.recordsBySkill ?? {}),
        [selectedSkill.name]: records.slice(0, -1)
      }
    });
  };

  const saveProgress = (): void => {
    if (!state) {
      return;
    }
    const nextProgress = { ...state.itemProgress };
    const nextTargets = { ...state.itemTargets };
    for (const item of items) {
      nextProgress[item.key] = Math.max(0, Math.round(Number(draft[item.key]) || 0));
      nextTargets[item.key] = Math.max(1, Math.round(Number(targetDraft[item.key]) || item.need));
    }
    update({ ...state, itemProgress: nextProgress, itemTargets: nextTargets });
    setEditingProgress(false);
  };

  const changeSelectedSkillMetric = (nextMetric: CustomPlanMetric): void => {
    if (!state || !selectedSkill) {
      return;
    }
    update({
      ...state,
      plan: {
        ...state.plan,
        skills: state.plan.skills.map((item) =>
          item.name === selectedSkill.name ? { ...item, metric: nextMetric } : item
        )
      }
    });
  };

  const changeSelectedSkillPeriod = (nextPeriod: CustomTargetPeriod): void => {
    if (!state || !selectedSkill) {
      return;
    }
    setPeriod(nextPeriod);
    update({
      ...state,
      plan: {
        ...state.plan,
        period: nextPeriod,
        skills: state.plan.skills.map((item) =>
          item.name === selectedSkill.name ? { ...item, period: nextPeriod } : item
        )
      },
      periodsBySkill: {
        ...state.periodsBySkill,
        [selectedSkill.name]: nextPeriod
      }
    });
  };

  const runInlineOptimize = async (): Promise<void> => {
    if (!state) {
      return;
    }
    if (!authToken) {
      onNeedLogin?.();
      return;
    }
    setOptimizeBusy(true);
    setOptimizeError('');
    setOptimizePreview(null);
    try {
      const description =
        optimizeNeed.trim() ||
        state.plan.description ||
        `在当前清单「${state.plan.title}」基础上增删改条目、优化节点，保留可执行的部分。`;
      const result = await API.generate(authToken, description, {
        scope: 'root',
        period,
        deadline: state.plan.deadline,
        basePlan: state.plan
      });
      const nextPlan: CustomPlan = {
        ...result.plan,
        id: state.plan.id,
        period,
        deadline: result.plan.deadline ?? state.plan.deadline,
        skills: result.plan.skills.map((skill) => {
          const old = state.plan.skills.find((item) => item.name === skill.name);
          return {
            ...skill,
            unit: skill.unit.trim() || '次',
            period,
            enabled: old?.enabled,
            quotas: old?.quotas,
            totalTarget: old?.totalTarget
          };
        })
      };
      setOptimizePreview(nextPlan);
    } catch (err) {
      setOptimizeError(err instanceof Error ? err.message : 'AI 优化失败，请稍后重试');
    } finally {
      setOptimizeBusy(false);
    }
  };

  const applyInlineOptimize = (): void => {
    if (!state || !optimizePreview) {
      return;
    }
    const rebuilt = createCustomPlanState(optimizePreview);
    const itemProgress: Record<string, number> = {};
    const itemTargets: Record<string, number> = {};
    for (const key of Object.keys(rebuilt.itemProgress)) {
      itemProgress[key] = state.itemProgress[key] ?? rebuilt.itemProgress[key] ?? 0;
      itemTargets[key] = state.itemTargets[key] ?? rebuilt.itemTargets[key] ?? 1;
    }
    update({
      ...rebuilt,
      itemProgress,
      itemTargets,
      dailyBySkill: state.dailyBySkill,
      targetsBySkill: state.targetsBySkill,
      periodsBySkill: state.periodsBySkill,
      recordsBySkill: state.recordsBySkill ?? rebuilt.recordsBySkill
    });
    setOptimizePreview(null);
    setOptimizeNeed('');
    setEditingMeta(false);
  };

  const savePlanMeta = (): void => {
    if (!state) {
      return;
    }
    const trimmed = deadlineDraft.trim();
    const quotas: Partial<Record<CustomTargetPeriod, number>> = {};
    for (const item of CUSTOM_PERIODS) {
      const value = Number(quotaDrafts[item.key]);
      if (Number.isFinite(value) && value > 0) {
        quotas[item.key] = Math.round(value);
      }
    }
    update({
      ...state,
      plan: {
        ...state.plan,
        title: titleDraft.trim() || state.plan.title,
        deadline: /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined,
        skills: state.plan.skills.map((skill) =>
          selectedSkill && skill.name === selectedSkill.name
            ? {
                ...skill,
                quotas
              }
            : skill
        )
      }
    });
    setEditingMeta(false);
  };

  const addCompletionItem = (): void => {
    const name = newItemName.trim();
    if (!state || !selectedSkill || !name) {
      return;
    }
    const id = `item_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const series: CustomSeries = {
      id,
      name,
      desc: `完成 ${name}`,
      icon: selectedSkill.icon,
      start: 1,
      end: 1,
      steps: 1,
      pointsStart: 10,
      pointsEnd: 10
    };
    update({
      ...state,
      plan: {
        ...state.plan,
        skills: state.plan.skills.map((skill) =>
          skill.name === selectedSkill.name
            ? { ...skill, series: [...skill.series, series] }
            : skill
        )
      },
      itemProgress: { ...state.itemProgress, [`${id}_1`]: 0 },
      itemTargets: { ...state.itemTargets, [`${id}_1`]: 1 }
    });
    setNewItemName('');
  };

  const saveCompletionItems = (): void => {
    if (!state || !selectedSkill) {
      return;
    }
    update({
      ...state,
      plan: {
        ...state.plan,
        skills: state.plan.skills.map((skill) =>
          skill.name === selectedSkill.name
            ? {
                ...skill,
                series: skill.series.map((series) => {
                  const draft = itemDrafts[series.id];
                  const name = draft?.trim();
                  return name ? { ...series, name, desc: `完成 ${name}` } : series;
                })
              }
            : skill
        )
      }
    });
    setManagingItems(false);
  };

  const removeCompletionItem = (series: CustomSeries): void => {
    if (!state || !selectedSkill) {
      return;
    }
    const itemProgress = { ...state.itemProgress };
    const itemTargets = { ...state.itemTargets };
    for (const key of Object.keys(itemProgress)) {
      if (key.startsWith(`${series.id}_`)) {
        delete itemProgress[key];
        delete itemTargets[key];
      }
    }
    update({
      ...state,
      plan: {
        ...state.plan,
        skills: state.plan.skills.map((skill) =>
          skill.name === selectedSkill.name
            ? { ...skill, series: skill.series.filter((item) => item.id !== series.id) }
            : skill
        )
      },
      itemProgress,
      itemTargets
    });
  };

  const skillOptions = availableSkills.map((item) => ({ key: item.name, label: item.name, icon: item.icon }));
  const skillTabs = skillOptions.length > 1 ? (
    <Segmented
      options={skillOptions}
      value={selectedSkill?.name ?? ''}
      onChange={onChangeSkill}
      accent={color.main}
      style={{ marginBottom: 14 }}
      compact
    />
  ) : null;

  if (previewPlan) {
    return (
      <PageScroll>
        <Surface tone="soft" style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <IconBadge icon="📝" accent={color.main} size={40} />
            <View style={{ flex: 1 }}>
              <UIText variant="bodyStrong">AI 草稿预览</UIText>
              <UIText variant="caption" tone="muted" style={{ marginTop: 2 }}>
                先检查并修改泛化条目，确认后再保存。
              </UIText>
            </View>
          </View>
        </Surface>

        <PlanThinking
          steps={
            reasoning.length > 0
              ? reasoning
              : buildFallbackReasoning(previewPlan, previewNeed)
          }
          accent={color.main}
          title="AI 的清单思路"
          subtitle="这是生成这份清单时采用的规划步骤，可以据此判断哪里需要调整。"
        />

        <PlanQa
          questions={questions}
          answers={qaAnswers}
          accent={color.main}
          busy={qaBusy}
          applied={qaApplied}
          error={qaError}
          onSelect={selectQaAnswer}
          onSubmit={() => void refinePreview()}
          onReset={() => setQaApplied(false)}
        />

        <Surface>
          <UIText variant="caption" tone="muted" style={styles.label}>
            一级标题
          </UIText>
          <TextInput
            value={previewPlan.title}
            onChangeText={(title) => setPreviewPlan((prev) => (prev ? { ...prev, title } : prev))}
            style={styles.dateInput}
            placeholder="给这份清单起一个具体标题"
            placeholderTextColor={palette.faint}
          />
          <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 12 }]}>
            检查周期
          </UIText>
          <View style={styles.metricGrid}>
            {CUSTOM_PERIODS.map((item) => {
              const active = (previewPlan.period ?? period) === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() =>
                    setPreviewPlan((prev) =>
                      prev
                        ? {
                            ...prev,
                            period: item.key,
                            skills: prev.skills.map((skill) => ({ ...skill, period: item.key }))
                          }
                        : prev
                    )
                  }
                  style={[
                    styles.metricCard,
                    active && { borderColor: color.main, backgroundColor: `${color.main}12` }
                  ]}
                >
                  <UIText variant="small" color={active ? color.main : palette.ink} style={{ fontWeight: '700' }}>
                    {item.label}
                  </UIText>
                  <UIText variant="caption" tone="muted" style={{ marginTop: 2 }}>
                    {item.hint}
                  </UIText>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
            <UIText variant="caption" tone="muted" style={styles.label}>
              截止日期（可选）
            </UIText>
            {previewPlan.deadline ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setPreviewPlan((prev) => (prev ? { ...prev, deadline: undefined } : prev))}
                hitSlop={6}
              >
                <UIText variant="caption" tone="muted">清除</UIText>
              </Pressable>
            ) : null}
          </View>
          <DateField
            value={previewPlan.deadline ?? ''}
            onChange={(deadline) => setPreviewPlan((prev) => (prev ? { ...prev, deadline } : prev))}
            accent={color.main}
            placeholder="不设截止日期也可以"
          />
        </Surface>

        <Surface>
          <UIText variant="caption" tone="muted" style={styles.label}>
            清单类型
          </UIText>
          <MetricPicker
            value={previewPlan.metric ?? metric}
            accent={color.main}
            onChange={(next) =>
              setPreviewPlan((prev) =>
                prev
                  ? {
                      ...prev,
                      metric: next,
                      skills: prev.skills.map((skill) =>
                        reshapeSkillForMetric({ ...skill, metric: next }, next)
                      )
                    }
                  : prev
              )
            }
          />
        </Surface>

        <SectionHeader
          title="二级清单 / 条目"
          caption="把「学习、练习、复盘」改成具体动作"
          style={{ marginTop: 20 }}
        />
        {previewPlan.skills.map((previewSkill, skillIndex) => (
          <Surface key={`${previewSkill.name}_${skillIndex}`} style={{ marginBottom: 9 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <TextInput
                value={previewSkill.icon}
                onChangeText={(icon) => editPreviewSkillIcon(skillIndex, icon)}
                style={[styles.dateInput, styles.previewIconInput]}
                placeholder="图标"
                placeholderTextColor={palette.faint}
              />
              <TextInput
                value={previewSkill.name}
                onChangeText={(name) => editPreviewSkill(skillIndex, name)}
                style={[styles.dateInput, { flex: 1 }]}
                placeholder="二级清单标题"
                placeholderTextColor={palette.faint}
              />
              {previewPlan.metric !== 'completion' ? (
                <TextInput
                  value={previewSkill.unit}
                  onChangeText={(unit) => editPreviewSkillUnit(skillIndex, unit)}
                  style={[styles.dateInput, styles.previewUnitInput]}
                  placeholder="单位"
                  placeholderTextColor={palette.faint}
                />
              ) : null}
              {previewPlan.skills.length > 1 ? (
                <Pressable accessibilityRole="button" onPress={() => removePreviewSkill(skillIndex)} style={styles.previewDelete}>
                  <UIText variant="caption" color={palette.danger}>删除</UIText>
                </Pressable>
              ) : null}
            </View>
            {previewSkill.series.map((series, seriesIndex) => (
              <View key={`${series.id}_${seriesIndex}`} style={styles.previewSeriesRow}>
                <UIText variant="bodyStrong" tone="muted" style={{ marginTop: 6 }}>[ ]</UIText>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <TextInput
                      value={series.name}
                      onChangeText={(name) => editPreviewSeries(skillIndex, seriesIndex, name)}
                      style={[styles.previewSeriesInput, { flex: 1 }]}
                      placeholder="条目名称"
                      placeholderTextColor={palette.faint}
                    />
                    {previewSkill.series.length > 1 ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => removePreviewSeries(skillIndex, seriesIndex)}
                        style={styles.previewSeriesDelete}
                      >
                        <UIText variant="caption" color={palette.danger}>删</UIText>
                      </Pressable>
                    ) : null}
                  </View>
                  <TextInput
                    value={series.desc}
                    onChangeText={(desc) => editPreviewSeriesDesc(skillIndex, seriesIndex, desc)}
                    style={[styles.previewSeriesInput, { marginTop: 4 }]}
                    placeholder="内容说明"
                    placeholderTextColor={palette.faint}
                  />
                  <UIText variant="caption" tone="faint" style={{ marginTop: 3 }}>
                    阶段 {seriesIndex + 1} · {series.start} → {series.end} {previewSkill.unit}
                  </UIText>
                  <SeriesGuide series={series} accent={color.main} compact />
                </View>
              </View>
            ))}
            <Pressable accessibilityRole="button" onPress={() => addPreviewSeries(skillIndex)} style={styles.previewAddRow}>
              <UIText variant="caption" color={color.deep} style={{ fontWeight: '700' }}>
                ＋ 添加条目
              </UIText>
            </Pressable>
          </Surface>
        ))}

        <AppButton
          label="保存这份清单"
          variant="primary"
          accent={color.main}
          onPress={confirmPreview}
          style={{ marginTop: 8 }}
        />
        <AppButton
          label="返回修改需求"
          variant="ghost"
          accent={color.main}
          onPress={() => {
            if (previewNeed) {
              setNeed(previewNeed);
            }
            setPreviewPlan(null);
            setReasoning([]);
            setQuestions([]);
            setQaAnswers({});
            setQaApplied(false);
            setQaError('');
          }}
          style={{ marginTop: 8 }}
        />
      </PageScroll>
    );
  }

  if (generating) {
    return (
      <PageScroll>
        <PlanThinking
          steps={THINKING_STEPS}
          accent={color.main}
          loading
          activeIndex={thinkingIndex}
          title="AI 正在思考这份清单"
          subtitle="理解目标 → 拆分清单 → 量化指标 → 可执行性检查"
        />
        <Surface tone="soft">
          <UIText variant="caption" tone="muted" align="center" style={{ lineHeight: 19 }}>
            {need.trim() ? `正在拆解：${need.trim()}` : '正在分析需求并设计二级清单…'}
          </UIText>
        </Surface>
      </PageScroll>
    );
  }

  if (!state && tab !== 'today') {
    return (
      <PageScroll>
        <Surface tone="soft" style={{ alignItems: 'center', paddingVertical: 30 }}>
          <IconBadge icon="📊" accent={color.main} size={44} />
          <UIText variant="bodyStrong" style={{ marginTop: 10 }}>暂无统计数据</UIText>
          <UIText variant="caption" tone="muted" style={{ marginTop: 4, textAlign: 'center' }}>
            先创建清单并记录一次。
          </UIText>
        </Surface>
      </PageScroll>
    );
  }

  if (!state || editingPlan) {
    return (
      <PageScroll>
        <Surface tone="soft" style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBadge icon="✨" accent={color.main} size={44} />
            <View style={{ flex: 1 }}>
              <UIText variant="bodyStrong">
                {state ? '重新生成清单' : '新建清单'}
              </UIText>
              <UIText variant="caption" tone="muted" style={{ marginTop: 2 }}>
                统一模板 · 四种类型 · 按天/周/月 · 可选截止日期
              </UIText>
            </View>
          </View>
        </Surface>
        <Surface>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <UIText variant="caption" tone="muted" style={styles.label}>
              截止日期（可选）
            </UIText>
            {deadlineInput ? (
              <Pressable accessibilityRole="button" onPress={() => setDeadlineInput('')} hitSlop={6}>
                <UIText variant="caption" tone="muted">清除</UIText>
              </Pressable>
            ) : null}
          </View>
          <DateField
            value={deadlineInput}
            onChange={setDeadlineInput}
            accent={color.main}
            placeholder="不设截止日期也可以"
          />
          <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 12, marginBottom: 6 }]}>
            检查周期
          </UIText>
          <View style={styles.metricGrid}>
            {CUSTOM_PERIODS.map((item) => {
              const active = period === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setPeriod(item.key)}
                  style={[
                    styles.metricCard,
                    active && { borderColor: color.main, backgroundColor: `${color.main}12` }
                  ]}
                >
                  <UIText variant="small" color={active ? color.main : palette.ink} style={{ fontWeight: '700' }}>
                    {item.label}
                  </UIText>
                  <UIText variant="caption" tone="muted" style={{ marginTop: 2 }}>
                    {item.hint}
                  </UIText>
                </Pressable>
              );
            })}
          </View>
          <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 12, marginBottom: 6 }]}>
            清单类型
          </UIText>
          <MetricPicker
            value={metric}
            accent={color.main}
            onChange={setMetric}
          />
          <AppButton
            label="使用当前类型模板"
            variant="soft"
            accent={color.main}
            size="sm"
            fullWidth
            onPress={() => {
              const template = CHECKLIST_TEMPLATES.find((item) => item.metric === metric);
              if (!template) {
                return;
              }
              const plan = buildTemplatePlan(template);
              setPreviewPlan({ ...plan, period, metric });
              setPreviewNeed(template.description);
              setReasoning(buildFallbackReasoning(plan, template.description));
              setQuestions(buildFallbackQuestions(plan.skills[0]?.name));
              setQaAnswers({});
              setQaApplied(false);
              setQaError('');
            }}
            style={{ marginTop: 9 }}
          />
          <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 14 }]}>
            你想坚持什么？
          </UIText>
          <TextInput
            value={need}
            onChangeText={setNeed}
            multiline
            placeholder="例如：我想用 3 个月准备考研，每天学数学、英语和政治，帮我拆成清单和阶段。"
            placeholderTextColor={palette.faint}
            style={styles.textarea}
            editable={!generating}
          />
          {error ? (
            <UIText variant="caption" color={palette.danger} style={{ marginTop: 8 }}>
              {error}
            </UIText>
          ) : null}
          {generating ? (
            <UIText variant="caption" tone="muted" style={{ marginTop: 8 }}>
              正在分析需求 → 拆分二级清单 → 设置阶段与清单…
            </UIText>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
            {state ? (
              <AppButton
                label="取消"
                variant="ghost"
                accent={color.main}
                onPress={() => {
                  setEditingPlan(false);
                  setError('');
                }}
                style={{ flex: 1 }}
              />
            ) : null}
            <AppButton
              label={generating ? '生成中…' : '生成清单'}
              variant="primary"
              accent={color.main}
              onPress={() => void generate()}
              disabled={generating}
              style={{ flex: 1.4 }}
            />
          </View>
          {isGuest ? (
            <Pressable accessibilityRole="button" onPress={onNeedLogin} style={{ marginTop: 12 }}>
              <UIText variant="caption" color={palette.brand} style={{ fontWeight: '700' }}>
                游客无法调用 AI，点这里登录
              </UIText>
            </Pressable>
          ) : null}
        </Surface>
      </PageScroll>
    );
  }

  const addFirstChild = (): void => {
    if (!state) {
      return;
    }
    const name = childName.trim();
    if (!name) {
      return;
    }
    const targetValue = childMetric === 'limit' ? 28 : childMetric === 'exceed' ? 10 : 1;
    const seriesId = `skill_${Date.now().toString(36)}`;
    const skill: CustomSkill = {
      name,
      icon: childMetric === 'limit' ? '🧾' : childMetric === 'multi' ? '🔀' : childMetric === 'exceed' ? '📈' : '✅',
      unit: childUnit.trim() || '次',
      metric: childMetric,
      period,
      series: [
        {
          id: seriesId,
          name,
          desc: `完成 {need} ${childUnit.trim() || '次'}`,
          icon: '📌',
          start: 1,
          end: targetValue,
          steps: 1,
          pointsStart: 0,
          pointsEnd: 0
        }
      ]
    };
    const key = `${seriesId}_1`;
    update({
      ...state,
      plan: { ...state.plan, skills: [...state.plan.skills, skill] },
      itemProgress: { ...state.itemProgress, [key]: 0 },
      itemTargets: { ...state.itemTargets, [key]: targetValue },
      targetsBySkill: {
        ...state.targetsBySkill,
        [name]: childMetric === 'limit' ? Math.max(1, targetValue) : 1
      },
      periodsBySkill: { ...state.periodsBySkill, [name]: period }
    });
    onChangeSkill(name);
  };

  if (state.plan.skills.length > 0 && availableSkills.length === 0) {
    return (
      <PageScroll>
        <Surface tone="soft" style={{ alignItems: 'center', paddingVertical: 28 }}>
          <IconBadge icon="☰" accent={color.main} size={46} />
          <UIText variant="h2" style={{ marginTop: 12 }}>所有二级清单已关闭</UIText>
          <UIText variant="small" tone="muted" align="center" style={{ marginTop: 6 }}>
            打开「清单管理」，开启需要的二级清单。
          </UIText>
          {onOpenSettings ? (
            <AppButton label="打开清单管理" accent={color.main} onPress={onOpenSettings} style={{ marginTop: 16 }} />
          ) : null}
        </Surface>
      </PageScroll>
    );
  }

  if (state.plan.skills.length === 0) {
    return (
      <PageScroll>
        <Surface>
          <UIText variant="bodyStrong">一级清单「{state.plan.title}」还没有二级清单</UIText>
          <UIText variant="caption" tone="muted" style={{ marginTop: 4 }}>
            直接在这里创建第一个二级清单。
          </UIText>
          <TextInput
            value={childName}
            onChangeText={setChildName}
            placeholder="二级标题，例如：数学真题"
            placeholderTextColor={palette.faint}
            style={[styles.dateInput, { marginTop: 12 }]}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <TextInput
              value={childUnit}
              onChangeText={setChildUnit}
              placeholder="单位"
              placeholderTextColor={palette.faint}
              style={[styles.dateInput, { width: 80, textAlign: 'center' }]}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, flex: 1 }}>
              {CUSTOM_PLAN_METRICS.map((item) => {
                const active = childMetric === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    onPress={() => setChildMetric(item.key)}
                    style={[
                      styles.skillMetricChip,
                      active && { borderColor: color.main, backgroundColor: color.tint }
                    ]}
                  >
                    <UIText variant="caption" color={active ? color.deep : palette.muted}>{item.label}</UIText>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <AppButton
            label="添加二级清单"
            fullWidth
            accent={color.main}
            onPress={addFirstChild}
            style={{ marginTop: 12 }}
          />
        </Surface>
      </PageScroll>
    );
  }

  const plan = state.plan;
  const gridItems = toGridItems(items);
  const periodLabel = customPeriodLabel(periodKey);

  const toggleItem = (item: CustomAchievementItem): void => {
    if (!state) {
      return;
    }
    update({
      ...state,
      itemProgress: {
        ...state.itemProgress,
        [item.key]: item.progress >= item.need ? 0 : item.need
      }
    });
  };

  const adjustItemProgress = (item: CustomAchievementItem, delta: number): void => {
    if (!state) {
      return;
    }
    const next = Math.max(0, Math.min(item.need, item.progress + delta));
    update({
      ...state,
      itemProgress: {
        ...state.itemProgress,
        [item.key]: next
      }
    });
  };




  if (tab === 'achievements') {
    return (
      <PageScroll>
        <Surface tone="soft" style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBadge icon="🏆" accent={color.main} size={44} />
            <View style={{ flex: 1 }}>
              <UIText variant="bodyStrong">{selectedSkill?.name ?? skill}成就</UIText>
              <UIText variant="caption" tone="muted" style={{ marginTop: 2 }}>
                {periodLabel} {todayCount} {unit} · 已解锁 {unlocked}/{items.length}
              </UIText>
            </View>
            <Pill label={`${unlocked}/${items.length}`} accent={color.main} tone="solid" />
          </View>
        </Surface>
        {editingProgress ? (
          <Surface style={{ marginTop: 8 }}>
            {items.map((item) => (
              <View key={item.key} style={styles.progressRow}>
                <IconBadge icon={item.icon} accent={color.main} size={28} />
                <UIText variant="caption" numberOfLines={1} style={{ flex: 1 }}>
                  {item.name}
                </UIText>
                <TextInput
                  value={draft[item.key] ?? String(item.progress)}
                  onChangeText={(value) => setDraft((current) => ({ ...current, [item.key]: value }))}
                  keyboardType="number-pad"
                  style={styles.progressInput}
                />
                <UIText variant="caption" tone="faint">/</UIText>
                <TextInput
                  value={targetDraft[item.key] ?? String(item.need)}
                  onChangeText={(value) => setTargetDraft((current) => ({ ...current, [item.key]: value }))}
                  keyboardType="number-pad"
                  style={styles.progressInput}
                />
                <UIText variant="caption" tone="faint">{item.unit}</UIText>
              </View>
            ))}
            <AppButton
              label="保存进度"
              variant="soft"
              accent={color.main}
              onPress={saveProgress}
              style={{ marginTop: 10 }}
            />
          </Surface>
        ) : (
          <>
            <AchievementGrid
              groups={[{ name: selectedSkill?.name ?? '成就', items: gridItems }]}
              accent={color.main}
              showHeader
            />
            <AppButton
              label="修改进度 / 目标"
              variant="soft"
              accent={color.main}
              onPress={() => setEditingProgress(true)}
              style={{ marginTop: 18 }}
            />
          </>
        )}
      </PageScroll>
    );
  }

  if (tab === 'stats' && isCompletion) {
    const completionRatio = items.length
      ? items.reduce((sum, item) => sum + Math.min(1, item.progress / Math.max(1, item.need)), 0) / items.length
      : 0;
    return (
      <PageScroll>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <StatTile value={unlocked} unit="项" label="已完成条目" accent={color.deep} icon="✅" />
          <StatTile value={items.length} unit="项" label="全部条目" accent={color.deep} icon="🗂" />
          <StatTile value={Math.round(completionRatio * 100)} unit="%" label="条目完成率" accent={color.deep} icon="📈" />
        </View>
        <SectionHeader
          title="条目进度"
          caption={`${selectedSkill?.name ?? ''} · 每条独立累计，进度可单独调整`}
          style={{ marginTop: 22 }}
        />
        <Surface>
          {items.length === 0 ? (
            <UIText variant="caption" tone="muted" align="center" style={{ paddingVertical: 16 }}>
              还没有条目，去清单编辑里添加
            </UIText>
          ) : null}
          {items.map((item) => {
            const ratioValue = item.need > 0 ? Math.min(1, item.progress / item.need) : 0;
            const done = item.progress >= item.need;
            return (
              <View key={item.key} style={styles.itemMonitorRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <UIText variant="caption" numberOfLines={1} style={{ flex: 1 }}>{item.name}</UIText>
                    <UIText variant="caption" color={done ? palette.success : color.deep} style={{ fontWeight: '700' }}>
                      {item.progress}/{item.need} {item.unit}
                    </UIText>
                  </View>
                  <ProgressBar
                    ratio={ratioValue}
                    color={done ? palette.success : color.main}
                    trackColor={palette.line}
                    height={5}
                    style={{ marginTop: 5 }}
                  />
                </View>
              </View>
            );
          })}
        </Surface>
      </PageScroll>
    );
  }

  if (tab === 'stats') {
    const daily = state?.dailyBySkill[selectedSkill?.name ?? ''] ?? {};
    const trend = customPeriodTrend(daily, statsPeriod, today);
    const periodTotal = customPeriodCount(daily, statsPeriod, today);
    const quota = target;
    const ratio = quota > 0 ? periodTotal / quota : 0;
    const bucketUnit = statsPeriod === 'week' ? '日均' : statsPeriod === 'month' ? '周均' : '月均';
    const average = trend.values.length
      ? Math.round((periodTotal / trend.values.length) * 10) / 10
      : 0;
    const peak = trend.values.length ? Math.max(...trend.values) : 0;
    const activeBuckets = trend.values.filter((value) => value > 0).length;
    return (
      <PageScroll>
        <Segmented
          options={[
            { key: 'week', label: '周' },
            { key: 'month', label: '月' },
            { key: 'quarter', label: '季' }
          ]}
          value={statsPeriod}
          onChange={(next) => setStatsPeriod(next as CustomTargetPeriod)}
          accent={color.main}
          compact
          style={{ marginBottom: 14 }}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <StatTile
            value={periodTotal}
            unit={unit}
            label={customPeriodLabel(statsPeriod).replace('本', '') + '累计'}
            accent={color.deep}
            icon={selectedSkill?.icon ?? '✨'}
          />
          <StatTile
            value={quota}
            unit={unit}
            label="额度"
            accent={color.deep}
            icon="🎯"
          />
          <StatTile
            value={Math.round(ratio * 100)}
            unit="%"
            label="完成率"
            accent={color.deep}
            icon="📈"
          />
        </View>
        <SectionHeader
          title={`${customPeriodLabel(statsPeriod)}趋势`}
          caption={`${plan.title} · ${selectedSkill?.name ?? ''} · 虚线为份额`}
          style={{ marginTop: 22 }}
        />
        <Surface>
          <LineChart
            values={trend.values}
            labels={trend.labels}
            unit={unit}
            target={quota}
            accent={color.main}
            height={156}
          />
        </Surface>
        <Surface style={{ marginTop: 12 }}>
          <View style={styles.statRow}>
            <UIText variant="caption" tone="muted">{bucketUnit}</UIText>
            <UIText variant="bodyStrong" color={color.deep}>{average} {unit}</UIText>
          </View>
          <View style={styles.statRow}>
            <UIText variant="caption" tone="muted">最高一段</UIText>
            <UIText variant="bodyStrong" color={color.deep}>{peak} {unit}</UIText>
          </View>
          <View style={styles.statRow}>
            <UIText variant="caption" tone="muted">有记录段数</UIText>
            <UIText variant="bodyStrong" color={color.deep}>{activeBuckets}/{trend.values.length}</UIText>
          </View>
          <View style={styles.statRow}>
            <UIText variant="caption" tone="muted">累计总量</UIText>
            <UIText variant="bodyStrong" color={color.deep}>
              {hasTotalTarget ? `${total}/${totalTarget} ${unit}` : `${total} ${unit}`}
            </UIText>
          </View>
          <View style={[styles.statRow, { borderBottomWidth: 0 }]}>
            <UIText variant="caption" tone="muted">剩余份额</UIText>
            <UIText variant="bodyStrong" color={periodTotal > quota ? palette.danger : color.deep}>
              {Math.max(0, quota - periodTotal)} {unit}
            </UIText>
          </View>
        </Surface>
        <UIText variant="caption" tone="faint" align="center" style={{ marginTop: 14, lineHeight: 17 }}>
          份额在「设置」里按天 / 周 / 月 / 季分别配置；趋势按当前二级清单汇总。
        </UIText>
      </PageScroll>
    );
  }

  return (
    <PageScroll>
      {skillTabs}
      <View style={styles.metaBar}>
        <Pill label={customPlanMetricLabel(selectedMetric)} accent={color.main} />
        <Pill label={customPeriodLabel(periodKey)} accent={color.main} tone="outline" />
        {plan.deadline ? (
          <Pill label={`截止 ${plan.deadline}`} accent={color.main} tone="outline" />
        ) : null}
      </View>
      <Modal
        visible={editingMeta}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingMeta(false)}
      >
        <View style={styles.editModalBackdrop}>
          <View style={styles.editModalSheet}>
            <ScrollView
              contentContainerStyle={{ paddingBottom: 20 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Surface style={{ marginBottom: 0 }}>
          <UIText variant="caption" tone="muted" style={styles.label}>清单标题</UIText>
          <TextInput
            value={titleDraft}
            onChangeText={setTitleDraft}
            style={styles.dateInput}
            placeholder="清单标题"
            placeholderTextColor={palette.faint}
          />
          <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 10 }]}>二级类型</UIText>
          <View style={styles.metaChips}>
            {CUSTOM_PLAN_METRICS.map((item) => {
              const active = selectedMetric === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => changeSelectedSkillMetric(item.key)}
                  style={[
                    styles.skillMetricChip,
                    active && { borderColor: color.main, backgroundColor: color.tint }
                  ]}
                >
                  <UIText variant="caption" color={active ? color.deep : palette.muted}>
                    {item.label}
                  </UIText>
                </Pressable>
              );
            })}
          </View>
          <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 10 }]}>检查周期</UIText>
          <View style={styles.metaChips}>
            {CUSTOM_PERIODS.map((item) => {
              const active = (periodKey ?? 'day') === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => changeSelectedSkillPeriod(item.key)}
                  style={[
                    styles.skillMetricChip,
                    active && { borderColor: color.main, backgroundColor: color.tint }
                  ]}
                >
                  <UIText variant="caption" color={active ? color.deep : palette.muted}>
                    {item.label}
                  </UIText>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
            <UIText variant="caption" tone="muted" style={styles.label}>截止日期（可选）</UIText>
            {deadlineDraft ? (
              <Pressable accessibilityRole="button" onPress={() => setDeadlineDraft('')} hitSlop={6}>
                <UIText variant="caption" tone="muted">清除</UIText>
              </Pressable>
            ) : null}
          </View>
          <DateField value={deadlineDraft} onChange={setDeadlineDraft} accent={color.main} placeholder="不设截止日期也可以" />
          <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 12 }]}>
            AI 优化（在当前基础上增删改条目、优化节点）
          </UIText>
          <TextInput
            value={optimizeNeed}
            onChangeText={setOptimizeNeed}
            placeholder="可选，例如：增加复盘节点，把数学拆得更细"
            placeholderTextColor={palette.faint}
            style={styles.textarea}
            multiline
          />
          <AppButton
            label={optimizeBusy ? 'AI 优化中…' : 'AI 优化条目 / 节点'}
            variant="soft"
            accent={color.main}
            disabled={optimizeBusy}
            onPress={() => void runInlineOptimize()}
            style={{ marginTop: 8 }}
          />
          {optimizeError ? (
            <UIText variant="caption" color={palette.danger} style={{ marginTop: 6 }}>
              {optimizeError}
            </UIText>
          ) : null}
          {optimizePreview ? (
            <Surface tone="soft" style={{ marginTop: 8 }}>
              <UIText variant="caption" tone="muted">
                AI 建议：{optimizePreview.skills.length} 个二级，
                {optimizePreview.skills.reduce(
                  (sum, skill) => sum + skill.series.reduce((count, series) => count + series.steps, 0),
                  0
                )}{' '}
                个节点，应用后已有进度尽量保留。
              </UIText>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <AppButton label="应用优化" accent={color.main} onPress={applyInlineOptimize} style={{ flex: 1 }} />
                <AppButton
                  label="放弃"
                  variant="ghost"
                  accent={color.main}
                  onPress={() => setOptimizePreview(null)}
                  style={{ flex: 1 }}
                />
              </View>
            </Surface>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <AppButton label="保存" accent={color.main} onPress={savePlanMeta} style={{ flex: 1 }} />
            <AppButton
              label="取消"
              variant="ghost"
              accent={color.main}
              onPress={() => {
                setEditingMeta(false);
                setTitleDraft(plan.title);
                setDeadlineDraft(plan.deadline ?? '');
              }}
              style={{ flex: 1 }}
            />
          </View>
              </Surface>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
        <View style={{ backgroundColor: color.wash, padding: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pill label={plan.title} accent={color.main} dot />
            <IconBadge icon={selectedSkill?.icon ?? plan.icon} accent={color.main} size={38} />
          </View>
          <UIText variant="caption" tone="muted" style={{ marginTop: 8 }}>
            {plan.description}
          </UIText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                <UIText variant="display" color={color.deep}>
                  {heroCurrent}
                </UIText>
                <UIText variant="small" tone="muted">
                  / {heroTarget} {heroUnit}
                </UIText>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <Pill label={`${selectedSkill?.name ?? ''} · ${unlocked}/${items.length}`} accent={color.main} />
              </View>
              <UIText variant="caption" tone="muted" style={{ marginTop: 7 }}>
                {heroStatus}
              </UIText>
            </View>
            <ProgressRing
              ratio={heroRatio}
              size={100}
              color={color.main}
              trackColor={`${color.main}16`}
              value={`${Math.round(heroRatio * 100)}`}
              unit="%"
              label={isCompletion ? '完成' : periodLabel}
            />
          </View>
        </View>
      </Surface>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <StatTile
          value={heroCurrent}
          unit={heroUnit}
          label={isCompletion ? '已完成' : periodLabel}
          accent={color.deep}
          icon={selectedSkill?.icon ?? '✨'}
        />
        <StatTile
          value={isLimit ? target : isCompletion ? items.length : unlocked}
          unit={isLimit ? unit : '项'}
          label={isLimit ? '周期上限' : isCompletion ? '总条目' : '已完成'}
          accent={color.deep}
          icon={isLimit ? '🧾' : isCompletion ? '🗂' : '✅'}
        />
        <StatTile
          value={
            isLimit
              ? Math.max(0, target - todayCount)
              : isCompletion
                ? Math.max(0, items.length - unlocked)
                : hasTotalTarget
                  ? `${total}/${totalTarget}`
                  : `${total}`
          }
          unit={isLimit ? unit : isCompletion ? '项' : unit}
          label={isLimit ? '剩余额度' : isCompletion ? '待完成' : '累计总量'}
          accent={color.deep}
          icon={isLimit ? '📉' : isCompletion ? '✅' : '📈'}
        />
      </View>

      {selectedSkill?.series[0] ? (
        <Surface tone="soft" style={{ marginTop: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <IconBadge icon="🧭" accent={color.main} size={32} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <UIText variant="bodyStrong">这次怎么做</UIText>
              <UIText variant="caption" tone="muted" style={{ marginTop: 2 }}>
                {selectedSkill.name} · 先看对象和方法，再按步骤完成
              </UIText>
            </View>
          </View>
          <SeriesGuide series={selectedSkill.series[0]} accent={color.main} />
        </Surface>
      ) : null}

      {milestones.length > 0 ? (
        <>
          <SectionHeader
            title="阶段性成就"
            caption={`达标标准：每日 ${dailyStandard} ${unit} · 截止 ${plan.deadline}`}
            style={{ marginTop: 22 }}
          />
          <Surface>
            {milestones.map((milestone) => (
              <View key={milestone.key} style={styles.milestoneRow}>
                <UIText variant="body" style={{ width: 24 }}>{milestone.icon}</UIText>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <UIText variant="bodyStrong" style={{ fontSize: 13 }}>{milestone.title}</UIText>
                  <UIText variant="caption" tone="muted">
                    {milestone.desc} · {milestone.current}/{milestone.need}
                  </UIText>
                </View>
                <UIText variant="caption" color={milestone.done ? color.main : palette.faint} style={{ fontWeight: '700' }}>
                  {milestone.done ? '已解锁' : '未解锁'}
                </UIText>
              </View>
            ))}
          </Surface>
        </>
      ) : null}

      {!isCompletion ? (
        <>
      <SectionHeader
        title="快速记录"
        caption={`点一下，立即记一次 · ${selectedSkill?.name ?? ''} · ${unit}`}
        style={{ marginTop: 22 }}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[1, 2, 5].map((count) => (
          <Pressable
            key={count}
            accessibilityRole="button"
            onPress={() => addRecord(count)}
            style={({ pressed }) => [
              styles.quickCard,
              { backgroundColor: color.wash, borderColor: `${color.main}33` },
              pressed && { opacity: 0.72 }
            ]}
          >
            <UIText variant="h2" color={color.deep}>
              +{count}
            </UIText>
            <UIText variant="caption" tone="muted">
              {unit}
            </UIText>
          </Pressable>
        ))}
      </View>
      <View style={styles.customRecordRow}>
        <TextInput
          value={customCount}
          onChangeText={setCustomCount}
          keyboardType="number-pad"
          placeholder={`自定义 ${unit}`}
          placeholderTextColor={palette.faint}
          style={[styles.dateInput, { flex: 1, textAlign: 'center' }]}
        />
        <AppButton
          label="记录"
          variant="soft"
          accent={color.main}
          disabled={!customCount.trim()}
          onPress={() => {
            const value = Math.max(0, Math.round(Number(customCount)));
            if (value > 0) {
              addRecord(value);
              setCustomCount('');
            }
          }}
          style={{ minWidth: 86 }}
        />
      </View>
      {lastRecord ? (
        <Pressable accessibilityRole="button" onPress={undoLastRecord} style={styles.undoRow}>
          <UIText variant="caption" tone="muted">
            ↩ 撤回上一条 +{lastRecord.count} {unit}
            {lastRecord.day === today
              ? ` · ${new Date(lastRecord.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
              : ` · ${lastRecord.day.slice(5)}`}
          </UIText>
        </Pressable>
      ) : null}
        </>
      ) : null}

      {isCompletion ? (
        <>
          <SectionHeader
            title="清单事项"
            caption={managingItems ? '改名称、删除或新增条目，保存后保留已有勾选进度' : `${selectedSkill?.name ?? ''} · 完成一条勾一条`}
            actionLabel={managingItems ? '完成' : '管理条目'}
            onAction={() => {
              if (managingItems) {
                saveCompletionItems();
              } else {
                setManagingItems(true);
              }
            }}
            accent={color.main}
            style={{ marginTop: 22 }}
          />
          {managingItems ? (
            <Surface>
              {(selectedSkill?.series ?? []).map((series) => (
                <View key={series.id} style={styles.itemEditRow}>
                  <TextInput
                    value={itemDrafts[series.id] ?? series.name}
                    onChangeText={(value) => setItemDrafts((prev) => ({ ...prev, [series.id]: value }))}
                    style={[styles.dateInput, { flex: 1 }]}
                    placeholder="条目内容"
                    placeholderTextColor={palette.faint}
                  />
                  <Pressable accessibilityRole="button" onPress={() => removeCompletionItem(series)} hitSlop={6}>
                    <UIText variant="caption" color={palette.danger} style={{ fontWeight: '700' }}>删除</UIText>
                  </Pressable>
                </View>
              ))}
              <View style={styles.itemEditRow}>
                <TextInput
                  value={newItemName}
                  onChangeText={setNewItemName}
                  style={[styles.dateInput, { flex: 1 }]}
                  placeholder="新增条目，例如：错题整理"
                  placeholderTextColor={palette.faint}
                />
                <Pressable accessibilityRole="button" onPress={addCompletionItem} hitSlop={6}>
                  <UIText variant="caption" color={color.main} style={{ fontWeight: '700' }}>添加</UIText>
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <AppButton label="保存条目" accent={color.main} onPress={saveCompletionItems} style={{ flex: 1 }} />
                <AppButton
                  label="取消"
                  variant="ghost"
                  accent={color.main}
                  onPress={() => {
                    setManagingItems(false);
                    setNewItemName('');
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </Surface>
          ) : (
            <>
              <Surface>
                {items.map((item) => {
                  const done = item.progress >= item.need;
                  return (
                    <View key={item.key} style={styles.deadlineRow}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: done }}
                        onPress={() => toggleItem(item)}
                        style={[styles.checkbox, done && { backgroundColor: color.main, borderColor: color.main }]}
                      >
                        {done ? <UIText variant="caption" color="#FFFFFF" style={{ fontWeight: '800' }}>✓</UIText> : null}
                      </Pressable>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <UIText variant="bodyStrong" style={{ fontSize: 13 }}>{item.name}</UIText>
                        <UIText variant="caption" tone="muted" numberOfLines={2}>{item.desc}</UIText>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <UIText variant="caption" color={done ? palette.success : color.deep} style={{ fontWeight: '700' }}>
                          {item.progress}/{item.need} {item.unit}
                        </UIText>
                        <View style={{ flexDirection: 'row', gap: 5 }}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`减少 ${item.name}`}
                            onPress={() => adjustItemProgress(item, -1)}
                            hitSlop={4}
                            style={styles.stepButton}
                          >
                            <UIText variant="caption" color={color.deep} style={{ fontWeight: '800' }}>−</UIText>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`增加 ${item.name}`}
                            onPress={() => adjustItemProgress(item, 1)}
                            hitSlop={4}
                            style={[styles.stepButton, { backgroundColor: color.tint, borderColor: `${color.main}55` }]}
                          >
                            <UIText variant="caption" color={color.deep} style={{ fontWeight: '800' }}>＋</UIText>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </Surface>
              {editingProgress ? (
                <Surface style={{ marginTop: 8 }}>
                  {items.map((item) => (
                    <View key={item.key} style={styles.progressRow}>
                      <IconBadge icon={item.icon} accent={color.main} size={28} />
                      <UIText variant="caption" numberOfLines={1} style={{ flex: 1 }}>
                        {item.name}
                      </UIText>
                      <TextInput
                        value={draft[item.key] ?? String(item.progress)}
                        onChangeText={(value) => setDraft((current) => ({ ...current, [item.key]: value }))}
                        keyboardType="number-pad"
                        style={styles.progressInput}
                      />
                      <UIText variant="caption" tone="faint">/</UIText>
                      <TextInput
                        value={targetDraft[item.key] ?? String(item.need)}
                        onChangeText={(value) => setTargetDraft((current) => ({ ...current, [item.key]: value }))}
                        keyboardType="number-pad"
                        style={styles.progressInput}
                      />
                      <UIText variant="caption" tone="faint">{item.unit}</UIText>
                    </View>
                  ))}
                  <AppButton
                    label="保存进度"
                    variant="soft"
                    accent={color.main}
                    onPress={saveProgress}
                    style={{ marginTop: 10 }}
                  />
                </Surface>
              ) : (
                <AppButton
                  label="修改条目进度 / 目标"
                  variant="ghost"
                  accent={color.main}
                  onPress={() => setEditingProgress(true)}
                  style={{ marginTop: 10 }}
                />
              )}
            </>
          )}
        </>
      ) : (
        <>
          <SectionHeader
            title="最近记录"
            caption={`${selectedSkill?.name ?? ''} · 近 7 天，单位 ${unit}`}
            style={{ marginTop: 22 }}
          />
          <Surface>
            {recentDays.map((entry) => {
              const ratioValue = target > 0 ? Math.min(1, entry.value / target) : 0;
              return (
                <View key={entry.day} style={styles.formRow}>
                  <UIText variant="caption" tone="muted" style={{ width: 48 }}>
                    {entry.day.slice(5)}
                  </UIText>
                  <View style={{ flex: 1 }}>
                    <ProgressBar ratio={ratioValue} color={color.main} height={5} />
                  </View>
                  <UIText variant="caption" color={entry.value > 0 ? color.deep : palette.faint} style={{ fontWeight: '700' }}>
                    {entry.value} {unit}
                  </UIText>
                </View>
              );
            })}
          </Surface>
        </>
      )}

      <AppButton
        label="重新生成清单"
        variant="ghost"
        accent={color.main}
        onPress={() => setEditingPlan(true)}
        style={{ marginTop: 18 }}
      />
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 6, fontWeight: '700' },
  editModalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(22, 32, 28, 0.32)'
  },
  editModalSheet: {
    maxHeight: '88%',
    marginHorizontal: 10,
    marginBottom: 10,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    padding: 12,
    ...shadow.float
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7
  },
  skillMetricRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12
  },
  metaBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12
  },
  metaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  quotaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quotaField: { width: '48%', gap: 3 },
  quotaInput: { paddingVertical: 8, textAlign: 'center' },
  itemEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  itemMonitorRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: palette.line },
  stepButton: {
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  customRecordRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  undoRow: {
    alignSelf: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 5,
    borderRadius: radius.pill,
    backgroundColor: palette.surfaceAlt
  },
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  milestoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  skillMetricChip: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: palette.surfaceAlt
  },
  metricEditButton: { paddingHorizontal: 6, paddingVertical: 5 },
  metricCard: {
    flexBasis: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.sm,
    backgroundColor: palette.surfaceAlt,
    paddingHorizontal: 9,
    paddingVertical: 8
  },
  textarea: {
    minHeight: 112,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.md,
    padding: 12,
    fontSize: 14,
    lineHeight: 20,
    color: palette.ink,
    textAlignVertical: 'top'
  },
  skillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  quickCard: {
    flex: 1,
    minHeight: 68,
    borderRadius: radius.md,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  progressInput: {
    width: 48,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 6,
    fontSize: 12,
    color: palette.ink,
    textAlign: 'right'
  },
  dateInput: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink
  },
  previewSeriesRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: palette.line
  },
  previewSeriesInput: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: radius.sm,
    paddingHorizontal: 9,
    paddingVertical: 7,
    fontSize: 13,
    color: palette.ink
  },
  previewIconInput: {
    width: 46,
    paddingHorizontal: 4,
    textAlign: 'center'
  },
  previewUnitInput: {
    width: 62,
    paddingHorizontal: 6,
    textAlign: 'center'
  },
  previewDelete: {
    paddingHorizontal: 8,
    paddingVertical: 8
  },
  previewSeriesDelete: {
    paddingHorizontal: 7,
    paddingVertical: 7
  },
  previewAddRow: {
    marginLeft: 27,
    marginTop: 6,
    paddingVertical: 5
  },
  deadlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: palette.faint,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface
  }
});
