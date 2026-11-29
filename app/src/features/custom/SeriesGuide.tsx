import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { CustomSeries } from '../../model/customPlan';
import { UIText } from '../../ui/primitives';

export interface SeriesGuideProps {
  series?: CustomSeries | null;
  accent: string;
  compact?: boolean;
}

// 清单不能只剩一个数字：对象、方法、步骤、完成标准都要能看见。
export function SeriesGuide({ series, accent, compact = false }: SeriesGuideProps): React.JSX.Element | null {
  if (!series) {
    return null;
  }
  const actions = series.actions ?? [];
  if (!series.object && !series.method && actions.length === 0 && !series.verify) {
    return null;
  }
  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      {series.object ? (
        <UIText variant="caption" color={accent} style={styles.object}>
          对象 · {series.object}
        </UIText>
      ) : null}
      {series.method ? (
        <UIText variant="caption" tone="muted" style={styles.line}>
          方法：{series.method}
        </UIText>
      ) : null}
      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((action, index) => (
            <View key={`${index}_${action}`} style={styles.actionRow}>
              <View
                style={[
                  styles.stepDot,
                  { backgroundColor: `${accent}18`, borderColor: `${accent}55` }
                ]}
              >
                <UIText variant="caption" color={accent} style={styles.stepText}>
                  {index + 1}
                </UIText>
              </View>
              <UIText variant="caption" style={styles.actionText}>
                {action}
              </UIText>
            </View>
          ))}
        </View>
      ) : null}
      {series.verify ? (
        <UIText variant="caption" tone="faint" style={styles.line}>
          完成标准：{series.verify}
        </UIText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 8, gap: 3 },
  wrapCompact: { marginTop: 5, gap: 2 },
  object: { fontWeight: '700' },
  line: { lineHeight: 17 },
  actions: { gap: 3, marginTop: 2 },
  actionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  stepDot: {
    width: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1
  },
  stepText: { fontSize: 9, lineHeight: 11, fontWeight: '800' },
  actionText: { flex: 1, lineHeight: 17 }
});
