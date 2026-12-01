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
  CHECK_SET_NAME_MAX,
  CHECK_TITLE_MAX,
  createCheck,
  createCheckSet,
  type Check,
  type CheckSet,
  type CheckUnits
} from '../../model/checkUnit';
import { buildFallbackQuestions } from '../custom/planGuidance';
import { PlanQa } from '../custom/PlanQa';
import { PlanThinking } from '../custom/PlanThinking';
import { CategoryChips, FieldLabel } from './checkUi';
import { buildCheckReasoning, planToChecks } from './aiDraft';
import { AppButton, IconBadge, PageScroll, Surface, UIText } from '../../ui/primitives';
import { palette, radius, space, useTheme } from '../../ui/theme';

const API = new CustomPlanApi();
const MIN_THINKING_MS = 1400;

const THINKING_STEPS: PlanReasoningStep[] = [
  {
    key: 'goal',
    title: '理解目标',
    detail: '读取你想坚持的事，先确认它适合拆成每天勾选的 check。'
  },
  {
    key: 'checks',
    title: '拆成 check',
    detail: '把目标拆成 2–4 条每天都能完成的小动作，每条只记「做了 / 没做」。'
  },
  {
    key: 'scope',
    title: '控制数量',
    detail: '去掉重复和不可量化的大目标，避免一天列太多做不完。'
  },
  {
    key: 'check',
    title: '可执行性检查',
    detail: '确认每条 check 当天能完成，不需要额外记录数值。'
  }
];

const NEED_PRESETS: { label: string; need: string }[] = [
  {
    label: '早起',
    need: '我想养成早起的习惯：每天 7 点前起床、拉伸一下、吃早餐，帮我拆成每天能勾掉的 check。'
  },
  {
    label: '英语',
    need: '我想每天学英语：背单词、听 10 分钟听力、读一段文章，帮我拆成每天能勾掉的 check。'
  },
  {
    label: '阅读',
    need: '我想养成每天阅读的习惯，读一点并写一句笔记，帮我拆成每天能勾掉的 check。'
  },
  {
    label: '工作节奏',
    need: '我想改善每天的工作节奏：早上列 3 件事、中午复盘一次、晚上写总结，帮我拆成每天能勾掉的 check。'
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

function draftNameOf(plan: CustomPlan): string {
  return (plan.title?.trim() || 'AI check 集').slice(0, CHECK_SET_NAME_MAX);
}

export interface AiCheckSetPanelProps {
  units: CheckUnits;
  defaultCategoryId?: string;
  authToken?: string;
  isGuest: boolean;
  onNeedLogin: () => void;
  onCreate: (set: CheckSet) => void;
  onCancel: () => void;
}

/** AI 生成 check 集：先生成草稿与规划思路，确认后才保存。 */
export function AiCheckSetPanel({
  units,
  defaultCategoryId,
  authToken,
  isGuest,
  onNeedLogin,
  onCreate,
  onCancel
}: AiCheckSetPanelProps): React.JSX.Element {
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
  const [draftName, setDraftName] = useState('');
  const [draftChecks, setDraftChecks] = useState<Check[]>([]);
  const [draftTitle, setDraftTitle] = useState('');
  const [categoryId, setCategoryId] = useState(
    defaultCategoryId ?? units.categories[0]?.id ?? ''
  );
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

  const applyResult = (nextPlan: CustomPlan, nextNeed: string): void => {
    const checks = planToChecks(nextPlan);
    setPlan(nextPlan);
    setDraftName(draftNameOf(nextPlan));
    setDraftChecks(checks);
    setReasoning(buildCheckReasoning(nextPlan, nextNeed));
    setQuestions(buildFallbackQuestions(nextPlan.skills[0]?.name));
    setAnswers({});
    setApplied(false);
    if (checks.length === 0) {
      setError('AI 没有给出可用的 check，换一种描述再试一次。');
    }
  };

  const generate = async (): Promise<void> => {
    const text = need.trim();
    if (!text) {
      setError('先说说你想养成什么习惯');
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
      applyResult(result.plan, text);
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
      setDraftName(draftNameOf(result.plan));
      setDraftChecks(planToChecks(result.plan));
      setReasoning(buildCheckReasoning(result.plan, need, answerList));
      setQuestions(result.questions.length > 0 ? result.questions : questions);
      setApplied(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '校准失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const addDraftCheck = (): void => {
    const title = draftTitle.trim().slice(0, CHECK_TITLE_MAX);
    if (!title) {
      return;
    }
    if (draftChecks.some((check) => check.title === title)) {
      setError('这条 check 已经在草稿里了');
      return;
    }
    setDraftChecks((prev) => [...prev, createCheck(title, '✅')]);
    setDraftTitle('');
    setError('');
  };

  const confirmCreate = (): void => {
    const name = draftName.trim().slice(0, CHECK_SET_NAME_MAX);
    if (!name) {
      setError('给这个 check 集起个名字');
      return;
    }
    const checks = draftChecks.filter((check) => check.title.trim());
    if (checks.length === 0) {
      setError('至少保留一条 check');
      return;
    }
    if (!categoryId) {
      setError('先选择一个分类');
      return;
    }
    setCreating(true);
    onCreate(
      createCheckSet({
        name,
        icon: plan?.icon && plan.icon !== '✨' ? plan.icon : '✨',
        categoryId,
        checks
      })
    );
  };

  const resetToInput = (): void => {
    setPlan(null);
    setReasoning([]);
    setQuestions([]);
    setAnswers({});
    setApplied(false);
    setDraftChecks([]);
    setDraftTitle('');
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
        AI 生成 check 集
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
            登录后可以让 AI 把目标拆成 check 集；{'\n'}游客也可以手动创建 check 集。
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
            <UIText variant="bodyStrong">描述你想坚持的事</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 4, lineHeight: 17 }}>
              AI 会把它拆成一组每天能勾掉的 check，并给出规划思路和追问。
            </UIText>
            <TextInput
              value={need}
              onChangeText={(next) => {
                setNeed(next);
                if (error) {
                  setError('');
                }
              }}
              placeholder="例如：我想每天学英语，背单词、听听力、读文章……"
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
              label="让 AI 拆成 check 集"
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
                title="AI 正在拆这份 check 集"
                subtitle="理解目标 → 拆成 check → 控制数量 → 可执行性检查"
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
            title="AI 的 check 集思路"
            subtitle="这是可复核的规划步骤，不是模型的隐藏思考"
          />

          <Surface style={{ marginTop: 14 }}>
            <FieldLabel label="check 集名称" hint={`${CHECK_SET_NAME_MAX} 字以内`} />
            <TextInput
              value={draftName}
              onChangeText={(next) => {
                setDraftName(next);
                if (error) {
                  setError('');
                }
              }}
              maxLength={CHECK_SET_NAME_MAX}
              style={styles.input}
            />

            <View style={{ marginTop: 16 }}>
              <FieldLabel label="分类" hint="只用于分组" />
              <CategoryChips
                categories={units.categories}
                value={categoryId}
                onChange={setCategoryId}
                accent={accent}
              />
            </View>

            <View style={{ marginTop: 16 }}>
              <FieldLabel label="check 条目" hint={`${draftChecks.length} 条`} />
              {draftChecks.map((check) => (
                <View key={check.id} style={styles.checkRow}>
                  <IconBadge icon={check.icon || '✅'} accent={accent} size={26} />
                  <UIText variant="small" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
                    {check.title}
                  </UIText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`移除 ${check.title}`}
                    onPress={() =>
                      setDraftChecks((prev) => prev.filter((item) => item.id !== check.id))
                    }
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
                  value={draftTitle}
                  onChangeText={setDraftTitle}
                  onSubmitEditing={addDraftCheck}
                  placeholder="再加一条 check"
                  placeholderTextColor={palette.faint}
                  maxLength={CHECK_TITLE_MAX}
                  returnKeyType="done"
                  style={styles.input}
                />
                <AppButton label="添加" size="sm" accent={accent} onPress={addDraftCheck} />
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
            label="创建 check 集并开始打卡"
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
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }
});
