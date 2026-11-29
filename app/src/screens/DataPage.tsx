import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { CustomPlanState } from '../model/customPlan';
import { CustomPanel } from '../features/custom/CustomPanel';
import { palette } from '../ui/theme';

export interface DataPageProps {
  state: CustomPlanState | null;
  onChangeState: (state: CustomPlanState) => void;
  skill: string;
  onChangeSkill: (skill: string) => void;
  authToken?: string;
  isGuest: boolean;
  onGoRecord: () => void;
}

// 「洞察」页只展示当前清单的统计。
export function DataPage({
  state,
  onChangeState,
  skill,
  onChangeSkill,
  authToken,
  isGuest
}: DataPageProps): React.JSX.Element {
  return (
    <View style={styles.root}>
      <View style={styles.body}>
        <CustomPanel
          tab="stats"
          state={state}
          onChangeState={onChangeState}
          skill={skill}
          onChangeSkill={onChangeSkill}
          authToken={authToken}
          isGuest={isGuest}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: palette.canvas },
  body: { flex: 1, minHeight: 0 }
});
