import React, { type ReactNode } from 'react';
import { View } from 'react-native';
import { IconBadge, Pill, Surface, UIText } from './primitives';
import { ProgressRing } from './ProgressRing';
import { radius } from './theme';

export interface MetricHeroProps {
  accent: string;
  deep: string;
  wash: string;
  icon: string;
  title: string;
  current: string;
  target: string;
  unit: string;
  ratio: number;
  status: string;
  period: string;
  typeLabel?: string;
  extra?: ReactNode;
}

// 所有「超过型」清单共用同一张进度头卡：喝水、听说读写。
export function MetricHero({
  accent,
  deep,
  wash,
  icon,
  title,
  current,
  target,
  unit,
  ratio,
  status,
  period,
  typeLabel = '超过型',
  extra
}: MetricHeroProps): React.JSX.Element {
  return (
    <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
      <View style={{ backgroundColor: wash, padding: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pill label={`${typeLabel} · ${period}`} accent={accent} dot />
          <IconBadge icon={icon} accent={accent} size={38} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <UIText variant="h2" color={deep}>{title}</UIText>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 4 }}>
              <UIText variant="display" color={deep}>{current}</UIText>
              <UIText variant="small" tone="muted">/ {target} {unit}</UIText>
            </View>
            <UIText variant="small" tone="muted" style={{ marginTop: 2 }}>{status}</UIText>
          </View>
          <ProgressRing
            ratio={ratio}
            size={108}
            color={accent}
            trackColor={`${accent}16`}
            value={`${Math.round(ratio * 100)}`}
            unit="%"
            label="达成"
          />
        </View>
        {extra ? <View style={{ marginTop: 16 }}>{extra}</View> : null}
      </View>
    </Surface>
  );
}
