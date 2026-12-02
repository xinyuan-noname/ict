import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  CustomPlanApi,
  type PlanAnswer,
  type PlanQuestion,
  type PlanReasoningStep
} from '../../api/customPlanApi';
import type { CustomPlan } from '../../model/customPlan';
import {
  ITEM_TITLE_MAX,
  SET_NAME_MAX,
  createItem,
  createItemSet,
  type Item,
  type ItemSet
} from '../../model/item';
import { buildItemReasoning, planToItemTitles } from '../items/aiDraft';
import { FieldLabel } from '../items/itemUi';
import { buildFallbackQuestions } from '../custom/planGuidance';
import { PlanQa } from '../custom/PlanQa';
import { PlanThinking } from '../custom/PlanThinking';
import { AppButton, IconBadge, PageScroll, Surface, UIText } from '../../ui/primitives';
import { palette, radius, space, useTheme } from '../../ui/theme';

const API = new CustomPlanApi();
const MIN_THINKING_MS = 1400;

const THINKING_STEPS: PlanReasoningStep[] = [
  {
    key: 'goal',
    title: '理解目标',
    detail: '读取你要完成的项目，确认它可以拆成一次性条目。'
  },
  {
    key: 'items',
    title: '拆成条目',
    detail: '把项目拆成 3–8 条可以一次完成的小条目。'
  },
  {
    key: 'scope',
    title: '控制数量',
    detail: '去掉重复和过大的条目，保证每条都有明确完成标准。'
  },
  {
    key: 'check',
    title: '可执行性检查',
    detail: '确认每条都能一次完成，需要每日数值的目标留给统计。'
  }
];

const NEED_PRESETS: { label: string; need: string }[] = [
  {
    label: '12 章复习',
    need: '我要复习专业课 12 章，每章要做笔记、例题和错题整理，帮我拆成一条条可以完成的条目。'
  },
  {
    label: '课程项目',
    need: '我要完成一个课程项目，需要做需求、设计、开发、测试和演示，帮我拆成可以完成的条目。'
  },
  {
    label: '毕业论文',
    need: '我要写毕业论文，需要选题、文献综述、开题、初稿、修改和答辩，帮我拆成条目。'
  },
  {
    label: '搬家',
    need: '我要搬家，需要整理物品、打包、预约搬家、清洁和入住，帮我拆成条目。'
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

export interface AiSetPanelProps {
  authToken?: string;
  isGuest: boolean;
  onNeedLogin: () => void;
  onCancel: () => void;
  onCreate: (set: ItemSet, items: Item[]) => void;
}

/** AI 生成清单集：先生成条目草稿与规划思路，确认后才保存。 */
export function AiSetPanel({
  authToken,
  isGuest,
  onNeedLogin,
  onCancel,
  onCreate
}: AiSetPanelProps): React.JSX.Element {
  const { feature } = useTheme();
  const accent = feature.custom.main;
  const deep = feature.custom.deep;

  const [need, setNeed] = useState('');
  const [busy, setBusy] = useState(false);
  const [thinkingIndex, setThinkingIndex] = useState(0);
  const [error, setError] = useState('');
  const [plan, setPlan] = useState<CustomPlan | null>(null);
  const [reasoning, setReasoning] = useState<PlanReasoningStep[]>([]);
  const [questions, setQuestions] = useState<PlanQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [applied, setApplied] = useState(false);
  const [setName, setSetName] = useState('');
  const [titles, setTitles] = useState<string[]>([]);
  const [titleDraft, setTitleDraft] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!busy) {
      return;
    }
    setThinkingIndex(0);
    const timers = [360, 720, 1080].map((delay, index) =>
      setTimeout(() => setThinkingIndex(index + 1), delay)
    );
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [busy]);

  const applyPlan = (nextPlan: CustomPlan, nextNeed: string): void => {
    setPlan(nextPlan);
    setSetName((nextPlan.title?.trim() || 'AI 清单集').slice(0, SET_NAME_MAX));
    setTitles(planToItemTitles(nextPlan));
    setReasoning(buildItemReasoning(nextPlan, nextNeed));
    setQuestions(buildFallbackQuestions(nextPlan.skills[0]?.name));
    setAnswers({});
    setApplied(false);
    if (planToItemTitles(nextPlan).length === 0) {
      setError('AI 没有给出可用的条目，换一种描述再试一次。');
    }
  };

  const generate = async (): Promise<void> => {
    const text = need.trim();
    if (!text) {
      setError('先说说你要完成什么');
      return;
    }
    if (isGuest || !authToken) {
      onNeedLogin();
      return;
    }
    const startedAt = Date.now();
    setBusy(true);
    setError('');
    setApplied(false);
    try {
      const result = await API.generate(authToken, text, { scope: 'root', period: 'day' });
      await waitForThinking(startedAt);
      applyPlan(result.plan, text);
      if (result.questions.length > 0) {
        setQuestions(result.questions);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const submitAnswers = async (): Promise<void> => {
    if (!plan || isGuest || !authToken) {
      return;
    }
    const answerList: PlanAnswer[] = questions.flatMap((question) => {
      const key = answers[question.id];
      const option = question.options.find((item) => item.key === key);
      return key && option ? [{ id: question.id, key, label: option.label }] : [];
    });
    if (answerList.length !== questions.length) {
      setError('先回答完全部问题');
      return;
    }
    const startedAt = Date.now();
    setBusy(true);
    setError('');
    try {
      const result = await API.generate(authToken, need.trim(), {
        scope: 'root',
        period: 'day',
        answers: answerList,
        basePlan: plan
      });
      await waitForThinking(startedAt);
      setPlan(result.plan);
      setSetName((result.plan.title?.trim() || setName || 'AI 清单集').slice(0, SET_NAME_MAX));
      setTitles(planToItemTitles(result.plan));
      setReasoning(buildItemReasoning(result.plan, need, answerList));
      setQuestions(result.questions.length > 0 ? result.questions : questions);
      setApplied(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '校准失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const addTitle = (): void => {
    const title = titleDraft.trim().slice(0, ITEM_TITLE_MAX);
    if (!title) {
      return;
    }
    if (titles.includes(title)) {
      setError('这条条目已经在草稿里了');
      return;
    }
    setTitles((prev) => [...prev, title]);
    setTitleDraft('');
    setError('');
  };

  const confirmCreate = (): void => {
    const name = setName.trim().slice(0, SET_NAME_MAX);
    if (!name) {
      setError('给这个清单集起个名字');
      return;
    }
    const validTitles = titles.filter((title) => title.trim());
    if (validTitles.length === 0) {
      setError('至少保留一条条目');
      return;
    }
    setCreating(true);
    const set = createItemSet({
      name,
      icon: plan?.icon && plan.icon !== '🎯' ? plan.icon : '✨'
    });
    onCreate(
      set,
      validTitles.map((title) => createItem({ title, setId: set.id }))
    );
  };

  const resetToInput = (): void => {
    setPlan(null);
    setReasoning([]);
    setQuestions([]);
    setAnswers({});
    setApplied(false);
    setTitles([]);
    setTitleDraft('');
    setError('');
  };

  const topRow = (
    <View style={styles.topRow}>
      <Pressable
        accessibilityRole="button"
        onPress={onCancel}
        hitSlop={8}
        style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}
      >
        <UIText variant="bodyStrong" color={deep}>
          ‹ 返回
        </UIText>
      </Pressable>
      <UIText variant="title" style={{ flex: 1, textAlign: 'center' }}>
        AI 生成清单集
      </UIText>
      <View style={{ width: 46 }} />
    </View>
  );

  if (isGuest || !authToken) {
    return (
      <PageScroll>
        {topRow}
        <Surface tone="soft" style={styles.gateCard}>
          <IconBadge icon="🔐" accent={accent} size={48} />
          <UIText variant="h2" style={{ marginTop: 12 }}>
            AI 生成需要登录
          </UIText>
          <UIText variant="small" tone="muted" align="center" style={{ marginTop: 5, lineHeight: 19 }}>
            登录后可以让 AI 把项目拆成清单集；游客也可以手动创建。
          </UIText>
          <AppButton
            label="去登录"
            accent={accent}
            fullWidth
            onPress={onNeedLogin}
            style={{ marginTop: 16 }}
          />
          <AppButton
            label="返回"
            variant="ghost"
            accent={accent}
            fullWidth
            onPress={onCancel}
            style={{ marginTop: 6 }}
          />
        </Surface>
      </PageScroll>
    );
  }

  return (
    <PageScroll>
      {topRow}

      {!plan ? (
        <>
          <Surface>
            <UIText variant="bodyStrong">描述要完成的项目</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 4, lineHeight: 17 }}>
              AI 会把项目拆成一条条可以一次完成的条目，并生成一个清单集。
            </UIText>
            <TextInput
              value={need}
              onChangeText={(next) => {
                setNeed(next);
                if (error) {
                  setError('');
                }
              }}
              placeholder="例如：复习 12 章，每章做笔记、例题和错题……"
              placeholderTextColor={palette.faint}
              multiline
              maxLength={200}
              style={styles.needInput}
            />
            <View style={styles.presetRow}>
              {NEED_PRESETS.map((preset) => (
                <Pressable
                  key={preset.label}
                  accessibilityRole="button"
                  onPress={() => {
                    setNeed(preset.need);
                    setError('');
                  }}
                  style={({ pressed }) => [styles.presetChip, pressed && { opacity: 0.7 }]}
                >
                  <UIText variant="caption" color={palette.muted}>
                    {preset.label}
                  </UIText>
                </Pressable>
              ))}
            </View>
            <AppButton
              label="让 AI 拆成清单集"
              accent={accent}
              fullWidth
              loading={busy}
              onPress={() => void generate()}
              style={{ marginTop: 14 }}
            />
          </Surface>

          {busy ? (
            <View style={{ marginTop: 14 }}>
              <PlanThinking
                steps={THINKING_STEPS}
                accent={accent}
                loading
                activeIndex={thinkingIndex}
                title="AI 正在拆这个项目"
                subtitle="理解目标 → 拆成条目 → 控制数量 → 可执行性检查"
              />
            </View>
          ) : null}

          {error ? (
            <UIText variant="small" color={palette.danger} style={{ marginTop: 10 }}>
              {error}
            </UIText>
          ) : null}
        </>
      ) : (
        <>
          <PlanThinking
            steps={reasoning}
            accent={accent}
            title="AI 的清单集思路"
            subtitle="这是可复核的规划步骤，不是模型的隐藏思考"
          />

          <Surface style={{ marginTop: 14 }}>
            <FieldLabel label="清单集名称" hint={`${SET_NAME_MAX} 字以内`} />
            <TextInput
              value={setName}
              onChangeText={(next) => {
                setSetName(next);
                if (error) {
                  setError('');
                }
              }}
              maxLength={SET_NAME_MAX}
              style={styles.input}
            />

            <View style={{ marginTop: 16 }}>
              <FieldLabel label="条目" hint={`${titles.length} 条`} />
              {titles.map((title) => (
                <View key={title} style={styles.itemRow}>
                  <IconBadge icon="✅" accent={accent} size={26} />
                  <UIText variant="small" numberOfLines={2} style={{ flex: 1, minWidth: 0 }}>
                    {title}
                  </UIText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`移除 ${title}`}
                    onPress={() => setTitles((prev) => prev.filter((item) => item !== title))}
                    hitSlop={8}
                  >
                    <UIText variant="caption" tone="faint">
                      ✕
                    </UIText>
                  </Pressable>
                </View>
              ))}
              <View style={styles.addRow}>
                <TextInput
                  value={titleDraft}
                  onChangeText={setTitleDraft}
                  onSubmitEditing={addTitle}
                  placeholder="再加一条条目"
                  placeholderTextColor={palette.faint}
                  maxLength={ITEM_TITLE_MAX}
                  returnKeyType="done"
                  style={styles.input}
                />
                <AppButton label="添加" size="sm" accent={accent} onPress={addTitle} />
              </View>
            </View>
          </Surface>

          <View style={{ marginTop: 14 }}>
            <PlanQa
              questions={questions}
              answers={answers}
              accent={accent}
              busy={busy}
              applied={applied}
              error={error && !busy ? error : undefined}
              onSelect={(questionId, optionKey) =>
                setAnswers((prev) => ({ ...prev, [questionId]: optionKey }))
              }
              onSubmit={() => void submitAnswers()}
              onReset={() => {
                setApplied(false);
                setAnswers({});
                setError('');
              }}
            />
          </View>

          {error && !busy && questions.length === 0 ? (
            <UIText variant="small" color={palette.danger} style={{ marginTop: 8 }}>
              {error}
            </UIText>
          ) : null}

          <AppButton
            label="创建清单集"
            accent={accent}
            fullWidth
            loading={creating}
            disabled={busy}
            onPress={confirmCreate}
            style={{ marginTop: 4 }}
          />
          <AppButton
            label="重新描述"
            variant="ghost"
            accent={accent}
            fullWidth
            onPress={resetToInput}
            style={{ marginTop: 6 }}
          />
        </>
      )}
      <View style={{ height: space.lg }} />
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 2, paddingBottom: 12 },
  back: { width: 46, paddingVertical: 4 },
  gateCard: { alignItems: 'center', paddingVertical: 28, marginTop: 10 },
  needInput: {
    marginTop: 12,
    minHeight: 88,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 20,
    color: palette.ink,
    textAlignVertical: 'top'
  },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  presetChip: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }
});
