import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { CheckSnapshot, CheckStore } from '../check/checkStore';
import type { ListKey } from '../navigation/shellState';
import type { SportStore } from '../sport/sportStore';
import type { EnglishSkill } from '../model/englishChecklist';
import type { CustomPlanMode, CustomPlanState } from '../model/customPlan';
import { panelsOf } from '../features/registry';
import { palette } from '../ui/theme';

export interface DataPageProps {
  checklist: ListKey;
  isGuest: boolean;
  englishSkill: EnglishSkill;
  enabledEnglishSkills: EnglishSkill[];
  onChangeEnglishSkill: (skill: EnglishSkill) => void;
  customPlanState: CustomPlanState | null;
  onChangeCustomPlanState: (state: CustomPlanState) => void;
  customMode: CustomPlanMode;
  customSkill: string;
  onChangeCustomSkill: (skill: string) => void;
  authToken?: string;
  waterSnapshot: CheckSnapshot;
  waterStore: CheckStore;
  sportStore?: SportStore;
  onGoRecord: () => void;
}

// 「洞察」页只保留统计；成就系统已移除。
export function DataPage({
  checklist,
  isGuest,
  englishSkill,
  enabledEnglishSkills,
  onChangeEnglishSkill,
  customPlanState,
  onChangeCustomPlanState,
  customMode,
  customSkill,
  onChangeCustomSkill,
  authToken,
  waterSnapshot,
  waterStore,
  sportStore
}: DataPageProps): React.JSX.Element {
  const panels = panelsOf(checklist);
  const context = {
    snapshot: waterSnapshot,
    store: waterStore,
    sportStore,
    isGuest,
    englishSkill,
    enabledEnglishSkills,
    onChangeEnglishSkill,
    customPlanState,
    onChangeCustomPlanState,
    customMode,
    customSkill,
    onChangeCustomSkill,
    authToken,
    onOpenProfile: () => undefined,
    onGoRecord: () => undefined
  };

  return (
    <View style={styles.root}>
      <View style={styles.body}>{panels.Stats(context)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: palette.canvas },
  body: { flex: 1, minHeight: 0 }
});
