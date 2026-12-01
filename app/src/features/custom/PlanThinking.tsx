import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { PlanReasoningStep } from '../../api/customPlanApi';
import { IconBadge, Pill, ProgressBar, Surface, UIText } from '../../ui/primitives';
import { palette, radius } from '../../ui/theme';

export interface PlanThinkingProps {
  steps: PlanReasoningStep[];
  accent: string;
  title?: string;
  subtitle?: string;
  loading?: boolean;
  activeIndex?: number;
}

// AI 规划思路：把「理解目标 → 拆分清单 → 量化指标 → 设计阶段」逐条展示出来。
// 这不是模型的隐式思维链，而是可复核的规划步骤。
export function PlanThinking({
  steps,
  accent,
  title = 'AI 正在思考这份 check 集',
  subtitle,
  loading = false,
  activeIndex = 0
}: PlanThinkingProps): React.JSX.Element {
  const progress = steps.length > 0 ? Math.min(1, (activeIndex + 1) / steps.length) : 0;
  return (
    <Surface tone="soft" style={styles.card}>
      <View style={styles.header}>
        <IconBadge icon={loading ? '🧠' : '💡'} accent={accent} size={38} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <UIText variant="bodyStrong">{title}</UIText>
          {subtitle ? (
            <UIText variant="caption" tone="muted" style={{ marginTop: 2, lineHeight: 17 }}>
              {subtitle}
            </UIText>
          ) : null}
        </View>
        {loading ? (
          <ActivityIndicator color={accent} size="small" />
        ) : (
          <Pill label={`${steps.length} 步`} accent={accent} />
        )}
      </View>

      <View style={styles.timeline}>
        {steps.map((step, index) => {
          const done = !loading || index < activeIndex;
          const active = loading && index === activeIndex;
          const pending = loading && index > activeIndex;
          return (
            <View key={step.key || `${index}`} style={styles.stepRow}>
              <View style={styles.rail}>
                <View
                  style={[
                    styles.dot,
                    done && { backgroundColor: accent, borderColor: accent },
                    active && { backgroundColor: `${accent}18`, borderColor: accent },
                    pending && { backgroundColor: palette.surface, borderColor: palette.line }
                  ]}
                >
                  <UIText
                    variant="caption"
                    color={done ? palette.white : active ? accent : palette.faint}
                    style={styles.dotText}
                  >
                    {done ? '✓' : `${index + 1}`}
                  </UIText>
                </View>
                {index < steps.length - 1 ? (
                  <View
                    style={[
                      styles.line,
                      { backgroundColor: done || active ? `${accent}55` : palette.line }
                    ]}
                  />
                ) : null}
              </View>
              <View style={[styles.stepBody, index === steps.length - 1 && { paddingBottom: 0 }]}>
                <UIText
                  variant="bodyStrong"
                  color={pending ? palette.muted : palette.ink}
                  style={{ fontSize: 13 }}
                >
                  {step.title}
                  {active ? ' …' : ''}
                </UIText>
                {step.detail ? (
                  <UIText
                    variant="caption"
                    tone={pending ? 'faint' : 'muted'}
                    style={{ marginTop: 2, lineHeight: 17 }}
                  >
                    {step.detail}
                  </UIText>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      {loading ? (
        <View style={{ marginTop: 14 }}>
          <ProgressBar ratio={progress} color={accent} height={4} />
        </View>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timeline: { marginTop: 16 },
  stepRow: { flexDirection: 'row', gap: 10 },
  rail: { width: 22, alignItems: 'center' },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  dotText: { fontSize: 10, lineHeight: 13, fontWeight: '800' },
  line: { width: 2, flex: 1, minHeight: 18, marginVertical: 3, borderRadius: 1 },
  stepBody: { flex: 1, minWidth: 0, paddingBottom: 16, borderRadius: radius.sm }
});
