import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { CustomPlanApi } from '../../api/customPlanApi';
import {
  createCustomPlanState,
  customSkillItems,
  type CustomAchievementItem,
  type CustomPlan,
  type CustomPlanMetric,
  type CustomPlanMode,
  type CustomPlanState,
  type CustomSeries,
  type CustomSkill,
  CUSTOM_PLAN_METRICS,
  customPlanMetricLabel
} from '../../model/customPlan';
import { businessToday } from '../../model/waterGoal';
import { buildTemplatePlan, CHECKLIST_TEMPLATES } from '../../model/customTemplates';
import { AchievementGrid, type AchievementItem } from '../../ui/AchievementGrid';
import { MetricHero } from '../../ui/MetricHero';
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
import { palette, radius, useTheme } from '../../ui/theme';
import { DateField } from '../../ui/DateField';

export interface CustomPanelProps {
  tab: 'today' | 'stats' | 'achievements';
  state: CustomPlanState | null;
  onChangeState: (state: CustomPlanState) => void;
  mode: CustomPlanMode;
  skill: string;
  onChangeSkill: (skill: string) => void;
  authToken?: string;
  isGuest: boolean;
  onNeedLogin?: () => void;
}

const API = new CustomPlanApi();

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

function daysUntil(deadline: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    return null;
  }
  const end = new Date(`${deadline}T23:59:59`).getTime();
  if (!Number.isFinite(end)) {
    return null;
  }
  return Math.ceil((end - Date.now()) / 86400000);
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
  mode,
  skill,
  onChangeSkill,
  authToken,
  isGuest,
  onNeedLogin
}: CustomPanelProps): React.JSX.Element {
  const { feature } = useTheme();
  const color = feature.custom;
  const [need, setNeed] = useState('');
  const [deadlineInput, setDeadlineInput] = useState('');
  const [metric, setMetric] = useState<CustomPlanMetric>(
    state?.plan.metric ?? (mode === 'deadline' ? 'completion' : 'exceed')
  );
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [editingPlan, setEditingPlan] = useState(false);
  const [editingDeadline, setEditingDeadline] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [deadlineDraft, setDeadlineDraft] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [previewPlan, setPreviewPlan] = useState<CustomPlan | null>(null);
  const [previewNeed, setPreviewNeed] = useState('');
  const [editingProgress, setEditingProgress] = useState(false);
  const [childName, setChildName] = useState('');
  const [childUnit, setChildUnit] = useState('次');
  const [childMetric, setChildMetric] = useState<CustomPlanMetric>('exceed');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [targetDraft, setTargetDraft] = useState<Record<string, string>>({});

  const selectedSkill = state?.plan.skills.find((item) => item.name === skill) ?? state?.plan.skills[0];
  const items = state && selectedSkill ? customSkillItems(state, selectedSkill.name) : [];
  const today = businessToday();
  const todayCount = state && selectedSkill ? state.dailyBySkill[selectedSkill.name]?.[today] ?? 0 : 0;
  const target = state && selectedSkill ? state.targetsBySkill[selectedSkill.name] ?? 1 : 1;
  const total = items.length ? Math.max(...items.map((item) => item.progress)) : 0;
  const unlocked = items.filter((item) => item.progress >= item.need).length;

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
    setMetric(state.plan.metric ?? (state.plan.mode === 'deadline' ? 'completion' : 'exceed'));
  }, [state?.plan.id, state?.plan.title, state?.plan.deadline, state?.plan.metric, state?.plan.mode]);

  useEffect(() => {
    if (!state) {
      setMetric(mode === 'deadline' ? 'completion' : 'exceed');
    }
  }, [mode, state?.plan.id]);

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
    if (mode === 'deadline' && !/^\d{4}-\d{2}-\d{2}$/.test(deadlineInput)) {
      setError('请填写截止日期，格式 YYYY-MM-DD');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const result = await API.generate(authToken, need.trim(), mode, mode === 'deadline' ? deadlineInput : undefined);
      const plan = {
        ...result.plan,
        skills: result.plan.skills.map((skill) => ({ ...skill, metric })),
        title:
          !result.plan.title ||
          ['我的清单', '自定义', '自定义清单'].includes(result.plan.title.trim())
            ? titleFromNeed(need)
            : result.plan.title,
        mode,
        metric,
        deadline: mode === 'deadline' ? deadlineInput : undefined
      };
      // 先进入可编辑预览，确认后才写入本地；避免 AI 泛化条目直接落库。
      setPreviewPlan(plan);
      setPreviewNeed(need.trim());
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
    const next = createCustomPlanState({
      ...previewPlan,
      skills: previewPlan.skills.map((skill) => ({
        ...skill,
        unit: skill.unit.trim() || '次'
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
    const next: CustomPlanState = {
      ...state,
      dailyBySkill: {
        ...state.dailyBySkill,
        [selectedSkill.name]: {
          ...(state.dailyBySkill[selectedSkill.name] ?? {}),
          [today]: todayCount + count
        }
      },
      itemProgress: { ...state.itemProgress }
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

  const skillOptions = state?.plan.skills.map((item) => ({ key: item.name, label: item.name, icon: item.icon })) ?? [];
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

        <Surface tone="soft" style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 6 }}>
            <IconBadge icon="💡" accent={color.main} size={28} />
            <UIText variant="bodyStrong">生成思路（摘要）</UIText>
          </View>
          <UIText variant="caption" tone="muted" numberOfLines={2}>
            目标：{previewNeed || previewPlan.title}
          </UIText>
          <UIText variant="caption" tone="muted" style={{ marginTop: 4 }}>
            拆分：{previewPlan.skills.map((item) => item.name).join(' / ')}
          </UIText>
          <UIText variant="caption" tone="muted" style={{ marginTop: 4 }}>
            阶段：
            {previewPlan.skills
              .map((item) => `${item.name} ${item.series[0]?.start ?? 0}→${item.series[0]?.end ?? 0}${item.unit}`)
              .join('；')}
          </UIText>
          <UIText variant="caption" tone="muted" style={{ marginTop: 4 }}>
            类型：{customPlanMetricLabel(previewPlan.metric)} ·{' '}
            {mode === 'deadline' ? `截止性 · ${previewPlan.deadline ?? '未设置截止日期'}` : '重复性'}
          </UIText>
        </Surface>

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
          {mode === 'deadline' ? (
            <>
              <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 10 }]}>
                截止日期
              </UIText>
              <DateField
                value={previewPlan.deadline ?? ''}
                onChange={(deadline) => setPreviewPlan((prev) => (prev ? { ...prev, deadline } : prev))}
                accent={color.main}
              />
            </>
          ) : null}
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
                      skills: prev.skills.map((skill) => ({ ...skill, metric: next }))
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
          onPress={() => setPreviewPlan(null)}
          style={{ marginTop: 8 }}
        />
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
            先在「重复」或「截止」中创建并记录清单。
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
            <IconBadge icon={mode === 'deadline' ? '◷' : '↻'} accent={color.main} size={44} />
            <View style={{ flex: 1 }}>
              <UIText variant="bodyStrong">
                {mode === 'deadline' ? '新建截止性清单' : '新建重复性清单'}
              </UIText>
              <UIText variant="caption" tone="muted" style={{ marginTop: 2 }}>
                {mode === 'deadline'
                  ? '一级标题、二级事项和截止日期分开创建'
                  : '一级标题、二级清单和条目都交给 AI 设计'}
              </UIText>
            </View>
          </View>
        </Surface>
        <Surface>
          {mode === 'deadline' ? (
            <View style={{ marginBottom: 12 }}>
              <UIText variant="caption" tone="muted" style={styles.label}>
                截止日期
              </UIText>
              <DateField value={deadlineInput} onChange={setDeadlineInput} accent={color.main} />
            </View>
          ) : null}
          <UIText variant="caption" tone="muted" style={[styles.label, { marginBottom: 6 }]}>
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
              setPreviewPlan(buildTemplatePlan(template));
              setPreviewNeed(template.description);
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
      itemTargets: { ...state.itemTargets, [key]: targetValue }
    });
    onChangeSkill(name);
  };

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
  const unit = selectedSkill?.unit ?? '次';
  const selectedMetric = selectedSkill?.metric ?? plan.metric ?? 'completion';
  const periodLabel =
    state?.periodsBySkill?.[selectedSkill?.name ?? ''] === 'week'
      ? '本周'
      : state?.periodsBySkill?.[selectedSkill?.name ?? ''] === 'month'
        ? '本月'
        : '今日';
  const isDeadline = plan.mode === 'deadline';
  const doneCount = items.filter((item) => item.progress >= item.need).length;
  const planItems = state
    ? state.plan.skills.flatMap((skillItem) => customSkillItems(state, skillItem.name))
    : [];
  const planDoneCount = planItems.filter((item) => item.progress >= item.need).length;
  const deadlineDays = plan.deadline ? daysUntil(plan.deadline) : null;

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

  const addDeadlineItem = (): void => {
    if (!state || !selectedSkill || !newItemName.trim()) {
      return;
    }
    const seriesId = `manual_${Date.now().toString(36)}`;
    const series: CustomSeries = {
      id: seriesId,
      name: newItemName.trim(),
      desc: '手动添加的截止事项',
      icon: '📌',
      start: 1,
      end: 1,
      steps: 1,
      pointsStart: 10,
      pointsEnd: 10
    };
    const skills = plan.skills.map((item) =>
      item.name === selectedSkill.name ? { ...item, series: [...item.series, series] } : item
    );
    const key = `${seriesId}_1`;
    update({
      ...state,
      plan: { ...plan, skills },
      itemProgress: { ...state.itemProgress, [key]: 0 },
      itemTargets: { ...state.itemTargets, [key]: 1 }
    });
    setNewItemName('');
  };

  if (isDeadline) {
    const archived = Boolean(plan.archivedAt);
    const allDone = planItems.length > 0 && planDoneCount === planItems.length;
    const toggleArchive = (): void => {
      if (!state) {
        return;
      }
      update({
        ...state,
        plan: archived
          ? { ...plan, archivedAt: undefined, completedAt: undefined }
          : { ...plan, archivedAt: new Date().toISOString(), completedAt: new Date().toISOString() }
      });
    };
    const saveDeadlineEdit = (): void => {
      if (!state) {
        return;
      }
      update({
        ...state,
        plan: {
          ...plan,
          title: titleDraft.trim() || plan.title,
          deadline: /^\d{4}-\d{2}-\d{2}$/.test(deadlineDraft.trim()) ? deadlineDraft.trim() : plan.deadline
        }
      });
      setEditingDeadline(false);
    };
    return (
      <PageScroll>
        {skillTabs}
        <Surface
          padding={0}
          radiusValue={radius.xl}
          style={{ overflow: 'hidden', opacity: archived ? 0.62 : 1 }}
        >
          <View style={{ backgroundColor: archived ? palette.surfaceAlt : color.wash, padding: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Pill label={archived ? '已归档' : '截止性'} accent={archived ? palette.muted : color.main} dot />
                <Pill label={customPlanMetricLabel(plan.metric)} accent={archived ? palette.muted : color.main} tone="outline" />
                {archived ? <Pill label="仍可调整" accent={palette.muted} tone="outline" /> : null}
              </View>
              <IconBadge icon={plan.icon} accent={archived ? palette.muted : color.main} size={38} />
            </View>
            <UIText variant="h2" color={archived ? palette.muted : color.deep} style={{ marginTop: 10 }}>
              {plan.title}
            </UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 4 }}>
              {plan.description}
            </UIText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
              <Pill
                label={
                  deadlineDays === null
                    ? `截止 ${plan.deadline ?? '未设置'}`
                    : deadlineDays >= 0
                      ? `剩余 ${deadlineDays} 天`
                      : `已截止 ${Math.abs(deadlineDays)} 天`
                }
                accent={archived ? palette.muted : color.main}
                tone={deadlineDays !== null && deadlineDays < 0 ? 'solid' : 'tint'}
              />
              <Pill
                label={`完成 ${doneCount}/${items.length}`}
                accent={archived ? palette.muted : color.main}
                tone="outline"
              />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16 }}>
              <View style={{ flex: 1 }}>
                <ProgressBar ratio={doneCount / Math.max(1, items.length)} color={archived ? palette.muted : color.main} height={8} />
                <UIText variant="caption" tone="faint" style={{ marginTop: 8 }}>
                  {archived ? '归档后仍可勾选事项、修改标题和日期。' : '勾选完成的事项，不再按天重复。'}
                </UIText>
              </View>
              <ProgressRing
                ratio={doneCount / Math.max(1, items.length)}
                size={92}
                color={archived ? palette.muted : color.main}
                trackColor={`${archived ? palette.muted : color.main}16`}
                value={`${doneCount}/${items.length}`}
                unit=""
                label="完成"
              />
            </View>
          </View>
        </Surface>

        {editingDeadline ? (
          <Surface style={{ marginTop: 12 }}>
            <UIText variant="caption" tone="muted" style={styles.label}>
              一级标题
            </UIText>
            <TextInput
              value={titleDraft}
              onChangeText={setTitleDraft}
              style={styles.dateInput}
              placeholder="清单标题"
              placeholderTextColor={palette.faint}
            />
            <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 10 }]}>
              截止日期
            </UIText>
            <DateField value={deadlineDraft} onChange={setDeadlineDraft} accent={color.main} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <AppButton
                label="保存修改"
                accent={color.main}
                onPress={saveDeadlineEdit}
                style={{ flex: 1 }}
              />
              <AppButton
                label="取消"
                variant="ghost"
                accent={color.main}
                onPress={() => {
                  setEditingDeadline(false);
                  setTitleDraft(plan.title);
                  setDeadlineDraft(plan.deadline ?? '');
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Surface>
        ) : null}

        <SectionHeader title="截止事项" caption={`${selectedSkill?.name ?? ''} · ${unit}`} style={{ marginTop: 22 }} />
        <Surface>
          {items.map((item) => {
            const done = item.progress >= item.need;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                onPress={() => toggleItem(item)}
                style={({ pressed }) => [styles.deadlineRow, pressed && { opacity: 0.7 }]}
              >
                <View style={[styles.checkbox, done && { backgroundColor: color.main, borderColor: color.main }]}>
                  {done ? <UIText variant="caption" color="#FFFFFF" style={{ fontWeight: '800' }}>✓</UIText> : null}
                </View>
                <IconBadge icon={item.icon} accent={color.main} size={30} />
                <View style={{ flex: 1 }}>
                  <UIText variant="bodyStrong" style={{ fontSize: 13 }}>{item.name}</UIText>
                  <UIText variant="caption" tone="muted" numberOfLines={1}>{item.desc}</UIText>
                </View>
                <UIText variant="caption" color={done ? palette.success : palette.faint} style={{ fontWeight: '700' }}>
                  {done ? '已完成' : '未完成'}
                </UIText>
              </Pressable>
            );
          })}
        </Surface>

        <Surface style={{ marginTop: 12 }}>
          <UIText variant="caption" tone="muted" style={styles.label}>
            添加截止事项
          </UIText>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={newItemName}
              onChangeText={setNewItemName}
              placeholder="例如：提交开题报告"
              placeholderTextColor={palette.faint}
              style={[styles.dateInput, { flex: 1 }]}
            />
            <AppButton
              label="添加"
              variant="soft"
              accent={color.main}
              onPress={addDeadlineItem}
              style={{ minWidth: 76 }}
            />
          </View>
        </Surface>

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          <AppButton
            label={editingDeadline ? '收起编辑' : '编辑标题 / 日期'}
            variant="soft"
            accent={color.main}
            onPress={() => setEditingDeadline((value) => !value)}
            style={{ flex: 1 }}
          />
          <AppButton
            label={archived ? '取消归档' : allDone ? '完成并归档' : '完成后归档'}
            variant={archived ? 'ghost' : 'primary'}
            accent={color.main}
            disabled={!archived && !allDone}
            onPress={toggleArchive}
            style={{ flex: 1.2 }}
          />
        </View>
        {!archived && !allDone ? (
          <UIText variant="caption" tone="faint" style={{ marginTop: 7, textAlign: 'center' }}>
            勾选全部事项后即可归档；归档后仍可调整。
          </UIText>
        ) : null}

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

  if (tab === 'achievements') {
    return (
      <PageScroll>
        <Surface tone="soft" style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBadge icon="🏆" accent={color.main} size={44} />
            <View style={{ flex: 1 }}>
              <UIText variant="bodyStrong">{selectedSkill?.name ?? skill}成就</UIText>
              <UIText variant="caption" tone="muted" style={{ marginTop: 2 }}>
                {isDeadline
                  ? `完成 ${doneCount}/${items.length} · 截止 ${plan.deadline ?? '未设置'}`
                  : `今日 ${todayCount} ${unit} · 已解锁 ${unlocked}/${items.length}`}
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

  if (tab === 'stats') {
    return (
      <PageScroll>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <StatTile
            value={isDeadline ? doneCount : todayCount}
            unit={isDeadline ? '项' : unit}
            label={isDeadline ? '已完成' : '今日'}
            accent={color.deep}
            icon={selectedSkill?.icon ?? '✨'}
          />
          <StatTile
            value={isDeadline ? Math.max(0, deadlineDays ?? 0) : total}
            unit={isDeadline ? '天' : unit}
            label={isDeadline ? '剩余天数' : '最高进度'}
            accent={color.deep}
            icon={isDeadline ? '⏳' : '📈'}
          />
          <StatTile
            value={isDeadline ? items.length : unlocked}
            unit="项"
            label={isDeadline ? '总事项' : '已完成'}
            accent={color.deep}
            icon={isDeadline ? '🗂️' : '🏅'}
          />
        </View>
        <SectionHeader title="清单结构" caption={plan.description} style={{ marginTop: 22 }} />
        <Surface>
          {plan.skills.map((item) => (
            <View key={item.name} style={styles.skillRow}>
              <IconBadge icon={item.icon} accent={color.main} size={30} />
              <View style={{ flex: 1 }}>
                <UIText variant="bodyStrong">{item.name}</UIText>
                <UIText variant="caption" tone="muted">
                  {item.series.length} 个条目 · 单位 {item.unit}
                </UIText>
              </View>
            </View>
          ))}
        </Surface>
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

  return (
    <PageScroll>
      {skillTabs}
      <View style={styles.skillMetricRow}>
        <UIText variant="caption" tone="muted" style={{ fontWeight: '700' }}>二级类型</UIText>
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
      {selectedMetric === 'exceed' ? (
        <MetricHero
          accent={color.main}
          deep={color.deep}
          wash={color.wash}
          icon={selectedSkill?.icon ?? plan.icon}
          title={`${selectedSkill?.name ?? plan.title}清单`}
          current={`${todayCount}`}
          target={`${target}`}
          unit={unit}
          ratio={Math.min(1, todayCount / Math.max(1, target))}
          period={periodLabel}
          typeLabel={customPlanMetricLabel(selectedMetric)}
          status={
            todayCount >= target
              ? `${periodLabel}目标已达成，保持节奏`
              : `还差 ${target - todayCount} ${unit}`
          }
          extra={
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill label={`${selectedSkill?.name ?? ''} · ${unlocked}/${items.length}`} accent={color.main} />
              <Pill label={`最高 ${total} ${unit}`} accent={color.main} tone="outline" />
            </View>
          }
        />
      ) : (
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
                  {todayCount}
                </UIText>
                <UIText variant="small" tone="muted">
                  / {target} {unit}
                </UIText>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <Pill label={`${selectedSkill?.name ?? ''} · ${unlocked}/${items.length}`} accent={color.main} />
              <Pill label={customPlanMetricLabel(plan.metric)} accent={color.main} tone="outline" />
                <Pill label={`最高 ${total} ${unit}`} accent={color.main} tone="outline" />
              </View>
            </View>
            <ProgressRing
              ratio={Math.min(1, todayCount / Math.max(1, target))}
              size={100}
              color={color.main}
              trackColor={`${color.main}16`}
              value={`${Math.round(Math.min(1, todayCount / Math.max(1, target)) * 100)}`}
              unit="%"
              label="今日"
            />
          </View>
        </View>
      </Surface>
      )}

      <SectionHeader title="快速记录" caption={`${selectedSkill?.name ?? ''} · 单位 ${unit}`} style={{ marginTop: 22 }} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[1, 2, 5].map((count) => (
          <Pressable
            key={count}
            accessibilityRole="button"
            onPress={() => addRecord(count)}
            style={({ pressed }) => [styles.quickCard, pressed && { opacity: 0.72 }]}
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

      <SectionHeader title="清单概览" caption={plan.title} style={{ marginTop: 22 }} />
      <Surface>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconBadge icon={plan.icon} accent={color.main} size={42} />
          <View style={{ flex: 1 }}>
            <UIText variant="bodyStrong">{plan.title}</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
              {plan.skills.map((item) => item.name).join(' / ')}
            </UIText>
          </View>
        </View>
        <ProgressBar ratio={Math.min(1, unlocked / Math.max(1, items.length))} color={color.main} height={7} />
      </Surface>

      <SectionHeader title="清单表单" caption={`${selectedSkill?.name ?? ''} · 勾选即完成`} style={{ marginTop: 22 }} />
      <Surface>
        {items.map((item) => {
          const done = item.progress >= item.need;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: done }}
              onPress={() => toggleItem(item)}
              style={({ pressed }) => [styles.deadlineRow, pressed && { opacity: 0.7 }]}
            >
              <View style={[styles.checkbox, done && { backgroundColor: color.main, borderColor: color.main }]}>
                {done ? <UIText variant="caption" color="#FFFFFF" style={{ fontWeight: '800' }}>✓</UIText> : null}
              </View>
              <View style={{ flex: 1 }}>
                <UIText variant="bodyStrong" style={{ fontSize: 13 }}>{item.name}</UIText>
                <UIText variant="caption" tone="muted" numberOfLines={2}>{item.desc}</UIText>
              </View>
              <UIText variant="caption" color={done ? palette.success : palette.faint} style={{ fontWeight: '700' }}>
                {done ? '已完成' : `${item.progress}/${item.need} ${unit}`}
              </UIText>
            </Pressable>
          );
        })}
      </Surface>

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
  skillMetricChip: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: palette.surfaceAlt
  },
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
