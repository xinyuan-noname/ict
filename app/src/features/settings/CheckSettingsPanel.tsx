import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import type { EnabledCategories } from '../../check/categorySettingsStore';
import {
  customPeriodLabel,
  customPlanMetricLabel,
  type CustomPlanState
} from '../../model/customPlan';
import { IconBadge, Surface, UIText } from '../../ui/primitives';
import { palette, radius, shadow, space, useTheme } from '../../ui/theme';
import { metricPalette } from '../custom/metricStyle';

export interface CheckSettingsPanelProps {
  plans: CustomPlanState[];
  enabled: EnabledCategories;
  onToggle: (id: string, enabled: boolean) => void;
  onToggleSkill: (id: string, skillName: string, enabled: boolean) => void;
  onOpen: (id: string) => void;
  onEditPlan: (id: string) => void;
  onEditSkill: (id: string, skillName: string) => void;
  onDeleteSkill: (id: string, skillName: string) => void;
  onIteratePlan: (id: string) => void;
  onIterateSkill: (id: string, skillName: string) => void;
  onDelete: (id: string) => void;
  onCreate: (level: 'root' | 'child', parentId?: string) => void;
  onAddSkill: (id: string, name: string) => void;
  onClose: () => void;
}

// 统一清单管理：没有内置/自定义之分，所有清单都是四种模板之一。
export function CheckSettingsPanel({
  plans,
  enabled,
  onToggle,
  onToggleSkill,
  onOpen,
  onEditPlan,
  onEditSkill,
  onDeleteSkill,
  onIteratePlan,
  onIterateSkill,
  onDelete,
  onCreate,
  onAddSkill,
  onClose
}: CheckSettingsPanelProps): React.JSX.Element {
  const { feature } = useTheme();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [skillDrafts, setSkillDrafts] = useState<Record<string, string>>({});
  const [editingPlanId, setEditingPlanId] = useState<string>('');

  const isEnabled = (id: string): boolean => enabled[id] !== false;

  const confirmDelete = (plan: CustomPlanState): void => {
    Alert.alert('删除清单', `删除「${plan.plan.title}」后，它的进度也会一并清除。`, [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => onDelete(plan.plan.id ?? '') }
    ]);
  };

  return (
    <View style={styles.overlay}>
      <Pressable accessibilityRole="button" onPress={onClose} style={styles.backdrop} />
      <Surface style={styles.sheet} padding={0} radiusValue={radius.xl}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <UIText variant="h2">清单管理</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
              默认只管理开关；点「编辑」后显示编辑、删除和添加二级
            </UIText>
          </View>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8} style={styles.close}>
            <UIText variant="bodyStrong" tone="muted">✕</UIText>
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.body}
          style={{ flexShrink: 1 }}
        >
          {plans.length === 0 ? (
            <Surface tone="soft" style={{ alignItems: 'center', paddingVertical: 24 }}>
              <UIText variant="body" tone="muted" align="center">
                还没有清单。新建后，{'\n'}它会和所有清单一样出现在「清单」页。
              </UIText>
            </Surface>
          ) : (
            plans.map((plan) => {
              const planId = plan.plan.id ?? plan.plan.title;
              const open = expanded[planId] ?? true;
              const enabledPlan = isEnabled(planId);
              const draft = skillDrafts[planId] ?? '';
              const planPalette = feature.custom;
              const editingPlan = editingPlanId === planId;
              return (
                <View
                  key={planId}
                  style={[styles.planCard, !enabledPlan && { opacity: 0.62 }]}
                >
                  <View style={styles.titleRow}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => onOpen(planId)}
                      style={styles.titleButton}
                    >
                      <IconBadge icon={plan.plan.icon} accent={planPalette.main} size={30} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <UIText variant="bodyStrong" numberOfLines={1}>{plan.plan.title}</UIText>
                        <UIText variant="caption" tone="muted" numberOfLines={1}>
                          {plan.plan.skills.length} 个二级 · {customPeriodLabel(plan.plan.period)}
                          {plan.plan.deadline ? ` · 截止 ${plan.plan.deadline.slice(5)}` : ''}
                        </UIText>
                      </View>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      onPress={() => setExpanded((prev) => ({ ...prev, [planId]: !open }))}
                      hitSlop={8}
                      style={{ paddingHorizontal: 4, paddingVertical: 8 }}
                    >
                      <UIText variant="caption" tone="muted">{open ? '▾' : '▸'}</UIText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setEditingPlanId(editingPlan ? '' : planId);
                        setExpanded((prev) => ({ ...prev, [planId]: true }));
                      }}
                      style={styles.editModeButton}
                    >
                      <UIText variant="caption" color={editingPlan ? palette.danger : feature.custom.deep} style={{ fontWeight: '700' }}>
                        {editingPlan ? '完成' : '编辑'}
                      </UIText>
                    </Pressable>
                    <Switch
                      value={enabledPlan}
                      onValueChange={(next) => onToggle(planId, next)}
                      trackColor={{ false: palette.line, true: `${feature.custom.main}66` }}
                      thumbColor={enabledPlan ? feature.custom.main : palette.faint}
                    />
                  </View>

                  {open ? (
                    <View style={styles.skillTree}>
                      {plan.plan.skills.map((skill) => {
                        const skillPalette = metricPalette(skill.metric ?? plan.plan.metric);
                        const skillEnabled = skill.enabled !== false;
                        return (
                          <View key={skill.name} style={[styles.skillRow, !skillEnabled && { opacity: 0.55 }]}>
                            <View style={styles.treeLine} />
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <UIText variant="caption" numberOfLines={1}>
                                {skill.icon} {skill.name}
                              </UIText>
                              <UIText variant="caption" tone="faint" numberOfLines={1}>
                                {customPlanMetricLabel(skill.metric ?? plan.plan.metric)} · {skill.unit}
                              </UIText>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              {editingPlan ? (
                                <>
                                  <Pressable
                                    accessibilityRole="button"
                                    onPress={() => onIterateSkill(planId, skill.name)}
                                    hitSlop={6}
                                  >
                                    <UIText variant="caption" color={skillPalette.main} style={{ fontWeight: '700' }}>迭代</UIText>
                                  </Pressable>
                                  <Pressable
                                    accessibilityRole="button"
                                    onPress={() => onEditSkill(planId, skill.name)}
                                    hitSlop={6}
                                  >
                                    <UIText variant="caption" color={skillPalette.main} style={{ fontWeight: '700' }}>编辑</UIText>
                                  </Pressable>
                                  <Pressable
                                    accessibilityRole="button"
                                    onPress={() =>
                                      Alert.alert('删除二级清单', `删除「${skill.name}」后，它的记录也会一并清除。`, [
                                        { text: '取消', style: 'cancel' },
                                        { text: '删除', style: 'destructive', onPress: () => onDeleteSkill(planId, skill.name) }
                                      ])
                                    }
                                    hitSlop={6}
                                  >
                                    <UIText variant="caption" color={palette.danger} style={{ fontWeight: '700' }}>删除</UIText>
                                  </Pressable>
                                </>
                              ) : null}
                              <Switch
                                value={skillEnabled}
                                onValueChange={(next) => onToggleSkill(planId, skill.name, next)}
                                trackColor={{ false: palette.line, true: `${skillPalette.main}66` }}
                                thumbColor={skillEnabled ? skillPalette.main : palette.faint}
                              />
                            </View>
                          </View>
                        );
                      })}
                      {editingPlan ? (
                        <>
                          <View style={styles.addSkillRow}>
                            <TextInput
                              value={draft}
                              onChangeText={(value) => setSkillDrafts((prev) => ({ ...prev, [planId]: value }))}
                              placeholder="新增二级清单，例如：复盘"
                              placeholderTextColor={palette.faint}
                              style={styles.skillInput}
                            />
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => {
                                if (!draft.trim()) {
                                  return;
                                }
                                onAddSkill(planId, draft);
                                setSkillDrafts((prev) => ({ ...prev, [planId]: '' }));
                              }}
                              style={styles.addSkillButton}
                            >
                              <UIText variant="caption" color={feature.custom.deep} style={{ fontWeight: '800' }}>
                                添加
                              </UIText>
                            </Pressable>
                          </View>
                          <View style={styles.planActions}>
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => onEditPlan(planId)}
                              style={styles.smallAction}
                            >
                              <UIText variant="caption" color={feature.custom.deep} style={{ fontWeight: '700' }}>
                                编辑清单
                              </UIText>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => onIteratePlan(planId)}
                              style={styles.smallAction}
                            >
                              <UIText variant="caption" color={feature.custom.deep} style={{ fontWeight: '700' }}>
                                迭代
                              </UIText>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => onOpen(planId)}
                              style={styles.smallAction}
                            >
                              <UIText variant="caption" color={feature.custom.deep} style={{ fontWeight: '700' }}>
                                打开
                              </UIText>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => confirmDelete(plan)}
                              style={[styles.smallAction, { backgroundColor: palette.dangerTint }]}
                            >
                              <UIText variant="caption" color={palette.danger} style={{ fontWeight: '700' }}>
                                删除
                              </UIText>
                            </Pressable>
                          </View>
                        </>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onCreate('root')}
            style={[styles.createButton, { borderColor: `${feature.custom.main}55`, paddingVertical: 11 }]}
          >
            <UIText variant="caption" color={feature.custom.deep} style={{ fontWeight: '800' }}>
              ＋ 新建清单
            </UIText>
          </Pressable>
        </View>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(22, 32, 28, 0.28)' },
  sheet: {
    maxHeight: '88%',
    marginHorizontal: 10,
    marginBottom: 10,
    overflow: 'hidden',
    ...shadow.float
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: space.xl,
    paddingTop: 18,
    paddingBottom: 8
  },
  close: { padding: 4 },
  body: { paddingHorizontal: space.xl, paddingBottom: 12, gap: 10 },
  planCard: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.lg,
    backgroundColor: palette.surface,
    padding: 12
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titleButton: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  editModeButton: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: palette.surfaceAlt
  },
  skillTree: { marginTop: 8, paddingLeft: 8 },
  skillRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3 },
  treeLine: {
    width: 10,
    height: 1,
    backgroundColor: palette.line,
    marginRight: 2
  },
  addSkillRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 8 },
  skillInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12,
    color: palette.ink
  },
  addSkillButton: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: palette.brandTint
  },
  planActions: { flexDirection: 'row', gap: 7, marginTop: 9 },
  smallAction: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: palette.surfaceAlt
  },
  footer: {
    paddingHorizontal: space.xl,
    paddingTop: 10,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: palette.line,
    backgroundColor: palette.surface
  },
  createButton: {
    borderWidth: 1,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface
  },
  footerButton: { flex: 1, paddingVertical: 10 }
});
