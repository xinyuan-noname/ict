import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type {
  StatChartBucket,
  StatisticKind
} from '../../model/statistic';
import { UIText } from '../../ui/primitives';
import { palette } from '../../ui/theme';

const CHART_HEIGHT = 74;

function formatValue(value: number): string {
  if (Math.abs(value) >= 10000) {
    return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  }
  return `${Math.round(value * 10) / 10}`;
}

/** 柱状图 + 折线趋势 + 目标线；纯 View 实现，不引入图表依赖。 */
export function StatChart({
  buckets,
  kind,
  unit,
  accent,
  target
}: {
  buckets: readonly StatChartBucket[];
  kind: StatisticKind;
  unit: string;
  accent: string;
  target?: number;
}): React.JSX.Element {
  const [width, setWidth] = useState(0);
  const values = buckets.filter((bucket) => bucket.hasValue).map((bucket) => bucket.value);
  const max = Math.max(1, target ?? 0, ...values) * 1.12;
  const hasAny = values.length > 0;
  const columnWidth = buckets.length > 0 && width > 0 ? width / buckets.length : 0;

  const points = buckets.flatMap((bucket, index) => {
    if (!bucket.hasValue || columnWidth <= 0) {
      return [];
    }
    return [
      {
        x: (index + 0.5) * columnWidth,
        y: CHART_HEIGHT - (bucket.value / max) * CHART_HEIGHT
      }
    ];
  });

  return (
    <View style={styles.wrap}>
      <View
        style={styles.chart}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {buckets.map((bucket, index) => {
          const height = bucket.hasValue
            ? Math.max(3, (bucket.value / max) * CHART_HEIGHT)
            : 2;
          return (
            <View
              key={bucket.key}
              style={[
                styles.barColumn,
                { width: columnWidth > 0 ? columnWidth : undefined }
              ]}
            >
              <View
                style={[
                  styles.bar,
                  {
                    height,
                    backgroundColor: bucket.hasValue
                      ? bucket.met
                        ? palette.success
                        : accent
                      : palette.line,
                    opacity: bucket.hasValue ? (index === buckets.length - 1 ? 1 : 0.72) : 1
                  }
                ]}
              />
            </View>
          );
        })}

        {target !== undefined && target > 0 ? (
          <View
            pointerEvents="none"
            style={[
              styles.targetLine,
              { bottom: (target / max) * CHART_HEIGHT }
            ]}
          />
        ) : null}

        {points.length > 1
          ? points.slice(1).map((point, index) => {
              const prev = points[index];
              if (!prev) {
                return null;
              }
              const dx = point.x - prev.x;
              const dy = point.y - prev.y;
              const length = Math.sqrt(dx * dx + dy * dy);
              const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
              return (
                <View
                  key={`segment_${index}`}
                  pointerEvents="none"
                  style={[
                    styles.segment,
                    {
                      width: length,
                      left: (prev.x + point.x) / 2 - length / 2,
                      top: (prev.y + point.y) / 2 - 1,
                      transform: [{ rotate: `${angle}deg` }]
                    }
                  ]}
                />
              );
            })
          : null}

        {points.map((point, index) => (
          <View
            key={`dot_${index}`}
            pointerEvents="none"
            style={[styles.dot, { left: point.x - 2.5, top: point.y - 2.5 }]}
          />
        ))}

        {!hasAny ? (
          <View pointerEvents="none" style={styles.emptyOverlay}>
            <UIText variant="caption" tone="faint">
              这个周期还没有记录
            </UIText>
          </View>
        ) : null}
      </View>

      <View style={styles.labels}>
        {buckets.map((bucket, index) => (
          <View
            key={`label_${bucket.key}`}
            style={[styles.labelCell, { width: columnWidth > 0 ? columnWidth : undefined }]}
          >
            <UIText
              variant="caption"
              tone={index === buckets.length - 1 ? 'ink' : 'faint'}
              numberOfLines={1}
              style={{ fontSize: 9 }}
            >
              {bucket.label}
            </UIText>
          </View>
        ))}
      </View>

      <View style={styles.legend}>
        <UIText variant="caption" tone="faint">
          {kind === 'reach' ? '柱：周期值 · 线：趋势' : '柱：周期值 · 线：趋势'}
        </UIText>
        {target !== undefined && target > 0 ? (
          <UIText variant="caption" tone="faint">
            目标 {formatValue(target)} {unit}
          </UIText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 10 },
  chart: {
    height: CHART_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    position: 'relative',
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '48%', borderTopLeftRadius: 3, borderTopRightRadius: 3, minWidth: 2 },
  targetLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderTopColor: palette.faint
  },
  segment: {
    position: 'absolute',
    height: 2,
    borderRadius: 1,
    backgroundColor: palette.ink,
    opacity: 0.55
  },
  dot: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: palette.ink,
    opacity: 0.6
  },
  emptyOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center'
  },
  labels: { flexDirection: 'row', marginTop: 4 },
  labelCell: { flex: 1, alignItems: 'center' },
  legend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4
  }
});
