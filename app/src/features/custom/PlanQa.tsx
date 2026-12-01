import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { PlanQuestion } from '../../api/customPlanApi';
import { AppButton, IconBadge, Pill, Surface, UIText } from '../../ui/primitives';
import { palette, radius } from '../../ui/theme';

export interface PlanQaProps {
  questions: PlanQuestion[];
  answers: Record<string, string>;
  accent: string;
  busy?: boolean;
  applied?: boolean;
  error?: string;
  onSelect: (questionId: string, optionKey: string) => void;
  onSubmit: () => void;
  onReset: () => void;
}

export function PlanQa({
  questions,
  answers,
  accent,
  busy = false,
  applied = false,
  error,
  onSelect,
  onSubmit,
  onReset
}: PlanQaProps): React.JSX.Element | null {
  if (questions.length === 0) {
    return null;
  }
  const answeredCount = questions.filter((question) => Boolean(answers[question.id])).length;
  const complete = answeredCount === questions.length;
  const labels = questions
    .map((question) => {
      const key = answers[question.id];
      return question.options.find((option) => option.key === key)?.label;
    })
    .filter((label): label is string => Boolean(label));

  if (applied) {
    return (
      <Surface tone="soft" style={styles.card}>
        <View style={styles.header}>
          <IconBadge icon="✅" accent={palette.success} size={34} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <UIText variant="bodyStrong">已按你的回答校准</UIText>
              <Pill label="已应用" accent={palette.success} />
            </View>
            <UIText variant="caption" tone="muted" style={{ marginTop: 3, lineHeight: 17 }}>
              {labels.join(' · ')}
            </UIText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 10 }}>
          <Pressable accessibilityRole="button" onPress={onReset} hitSlop={8}>
            <UIText variant="caption" color={accent} style={{ fontWeight: '700' }}>
              再调整一次
            </UIText>
          </Pressable>
        </View>
      </Surface>
    );
  }

  return (
    <Surface tone="soft" style={styles.card}>
      <View style={styles.header}>
        <IconBadge icon="🤝" accent={accent} size={36} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <UIText variant="bodyStrong">再回答 {questions.length} 个问题，check 集会更贴合你</UIText>
          <UIText variant="caption" tone="muted" style={{ marginTop: 2, lineHeight: 17 }}>
            AI 会按你的时间、基础和节奏重新调整 check 的数量与难度。
          </UIText>
        </View>
        {busy ? <ActivityIndicator color={accent} size="small" /> : null}
      </View>

      {questions.map((question, index) => (
        <View key={question.id} style={[styles.question, index > 0 && styles.questionBorder]}>
          <UIText variant="bodyStrong" style={{ fontSize: 13 }}>
            {question.prompt}
          </UIText>
          <View style={styles.options}>
            {question.options.map((option) => {
              const active = answers[question.id] === option.key;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  disabled={busy}
                  onPress={() => onSelect(question.id, option.key)}
                  style={[
                    styles.option,
                    active && { borderColor: accent, backgroundColor: `${accent}14` }
                  ]}
                >
                  <UIText
                    variant="caption"
                    color={active ? accent : palette.muted}
                    style={{ fontWeight: active ? '700' : '500' }}
                  >
                    {option.label}
                  </UIText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}

      {error ? (
        <UIText variant="caption" color={palette.danger} style={{ marginTop: 10 }}>
          {error}
        </UIText>
      ) : null}

      <AppButton
        label={busy ? '正在根据回答调整…' : '用这些回答完善 check 集'}
        fullWidth
        accent={accent}
        disabled={busy || !complete}
        onPress={onSubmit}
        style={{ marginTop: 14 }}
      />
      {!complete ? (
        <UIText variant="caption" tone="faint" align="center" style={{ marginTop: 7 }}>
          还有 {questions.length - answeredCount} 个问题未回答
        </UIText>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  question: { marginTop: 14 },
  questionBorder: { borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 13 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8 },
  option: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 7
  }
});
