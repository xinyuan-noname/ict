import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { CHECKLIST_METRICS, checklistsOf } from '../../check/checklistRegistry';
import { BUILTIN_LIST_KEYS, type EnabledLists } from '../../check/checkSettingsStore';
import type { EnabledCategories } from '../../check/categorySettingsStore';
import { ENGLISH_SKILLS } from '../../model/englishChecklist';
import type { CustomPlanMode, CustomPlanState } from '../../model/customPlan';
import { CUSTOM_PLAN_METRICS, customPlanMetricLabel, type CustomPlanMetric } from '../../model/customPlan';
import type { Category, ListKey } from '../../navigation/shellState';
import { AppButton, IconBadge, Pill, Sheet, Surface, UIText } from '../../ui/primitives';
import { palette, radius, shadow, space, useTheme } from '../../ui/theme';

export interface CheckSettingsPanelProps {
  enabled: EnabledLists;
  enabledCategories: EnabledCategories;
  customPlans: CustomPlanState[];
  mode: CustomPlanMode;
  onToggle: (key: ListKey, enabled: boolean) => void;
  onToggleCategory: (key: string, enabled: boolean) => void;
  onOpenCustom: (id: string) => void;
  onDeleteCustom: (id: string) => void;
  onCreateCustom: (mode: CustomPlanMode) => void;
  onCreateRoot: (title: string) => string;
  onCreateChild: (planId: string, name: string, unit: string, metric: CustomPlanMetric) => void;
  onAddCustomSkill: (id: string, name: string) => void;
  onClose: () => void;
}

const CATEGORY_TITLES: { key: Category; label: string; icon: string }[] = [
  { key: 'health', label: '生活', icon: '🏡' },
  { key: 'learning', label: '英语', icon: '📖' }
];

export function CheckSettingsPanel({
  enabled,
  enabledCategories,
  customPlans,
  mode,
  onToggle,
  onToggleCategory,
  onOpenCustom,
  onDeleteCustom,
  onCreateCustom,
  onCreateRoot,
  onCreateChild,
  onAddCustomSkill,
  onClose
}: CheckSettingsPanelProps): React.JSX.Element {
  const { feature } = useTheme();
  const isDeadline = mode === 'deadline';
  const modeLabel = isDeadline ? '截止性' : '重复性';
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    health: true,
    learning: true
  });
  const [skillDrafts, setSkillDrafts] = useState<Record<string, string>>({});
  const [createMode, setCreateMode] = useState<'root' | 'child' | null>(null);
  const [rootTitle, setRootTitle] = useState('');
  const [childName, setChildName] = useState('');
  const [childUnit, setChildUnit] = useState('次');
  const [childMetric, setChildMetric] = useState<CustomPlanMetric>('completion');
  const [childParent, setChildParent] = useState('');

  const openChildCreate = (): void => {
    setChildParent(customPlans[0]?.plan.id ?? '');
    setCreateMode('child');
  };

  const toggleExpanded = (key: string): void => {
    setExpanded((prev) => ({ ...prev, [key]: !(prev[key] ?? false) }));
  };

  const confirmDelete = (plan: CustomPlanState): void => {
    Alert.alert('删除自定义清单', `删除「${plan.plan.title}」后，它的进度也会一并清除。`, [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => onDeleteCustom(plan.plan.id ?? '') }
    ]);
  };

  const categoryEnabled = (key: string): boolean => enabledCategories[key] === true;

  const renderEnglishSkills = (): React.JSX.Element => (
    <View>
      {ENGLISH_SKILLS.map((skill) => {
        const settingKey = `english:${skill.key}`;
        const enabledSkill = categoryEnabled(settingKey);
        return (
          <View key={skill.key} style={styles.row}>
            <View style={styles.treeLine} />
            <IconBadge icon={skill.icon} accent={feature.english.main} size={28} />
            <View style={{ flex: 1 }}>
              <UIText variant="bodyStrong">{skill.label}</UIText>
              <UIText variant="caption" tone="muted">二级 · 超过型 · 英语{skill.label}清单</UIText>
            </View>
            <Switch
              value={enabledSkill}
              onValueChange={(next) => onToggleCategory(settingKey, next)}
              trackColor={{ false: palette.line, true: `${feature.english.main}66` }}
              thumbColor={enabledSkill ? feature.english.main : palette.faint}
            />
          </View>
        );
      })}
    </View>
  );

  const renderBuiltinCategory = (category: { key: Category; label: string; icon: string }): React.JSX.Element => {
    const open = expanded[category.key] ?? false;
    const enabledCategory = categoryEnabled(category.key);
    return (
      <View key={category.key} style={styles.categoryGroup}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => toggleExpanded(category.key)}
          style={styles.categoryHeader}
        >
          <UIText variant="caption" tone="muted">{category.icon}</UIText>
          <UIText variant="bodyStrong" style={{ flex: 1 }}>{category.label}</UIText>
          <UIText variant="caption" tone="faint">一级</UIText>
          <UIText variant="caption" tone="muted">{open ? '▾' : '▸'}</UIText>
          <Switch
            value={enabledCategory}
            onValueChange={(next) => onToggleCategory(category.key, next)}
            trackColor={{ false: palette.line, true: `${palette.brand}66` }}
            thumbColor={enabledCategory ? palette.brand : palette.faint}
          />
        </Pressable>
        {open ? (
          category.key === 'learning' ? (
            renderEnglishSkills()
          ) : (
            checklistsOf(category.key)
              .filter((item) => BUILTIN_LIST_KEYS.includes(item.key))
              .map((item) => {
                const color = feature[item.key];
                const value = enabled[item.key] === true;
                return (
                  <View key={item.key} style={styles.row}>
                    <View style={styles.treeLine} />
                    <IconBadge icon={item.icon} accent={color.main} size={30} />
                    <View style={{ flex: 1 }}>
                      <UIText variant="bodyStrong">{item.name}</UIText>
                      <UIText variant="caption" tone="muted">
                        二级 · {CHECKLIST_METRICS[item.metric].label} · {item.tagline}
                      </UIText>
                    </View>
                    <Switch
                      value={value}
                      onValueChange={(next) => onToggle(item.key, next)}
                      trackColor={{ false: palette.line, true: `${color.main}66` }}
                      thumbColor={value ? color.main : palette.faint}
                    />
                  </View>
                );
              })
          )
        ) : null}
      </View>
    );
  };

  const renderCustomPlan = (plan: CustomPlanState): React.JSX.Element => {
    const planId = plan.plan.id ?? plan.plan.title;
    const open = expanded[planId] ?? true;
    const enabledPlan = categoryEnabled(planId);
    const archived = Boolean(plan.plan.archivedAt);
    const draft = skillDrafts[planId] ?? '';
    return (
      <View
        key={planId}
        style={[styles.customPlanCard, (!enabledPlan || archived) && { opacity: 0.6 }]}
      >
        <View style={styles.customTitleRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpenCustom(planId)}
            style={styles.customTitleButton}
          >
            <IconBadge icon={plan.plan.icon} accent={feature.custom.main} size={30} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <UIText variant="bodyStrong">{plan.plan.title}</UIText>
                {archived ? <Pill label="已归档" accent={palette.muted} tone="outline" /> : null}
              </View>
              <UIText variant="caption" tone="muted">
                一级 · {plan.plan.skills.length} 个二级清单
              </UIText>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            onPress={() => toggleExpanded(planId)}
            hitSlop={8}
            style={{ paddingHorizontal: 4, paddingVertical: 8 }}
          >
            <UIText variant="caption" tone="muted">{open ? '▾' : '▸'}</UIText>
          </Pressable>
          <Switch
            value={enabledPlan}
            onValueChange={(next) => onToggleCategory(planId, next)}
            trackColor={{ false: palette.line, true: `${feature.custom.main}66` }}
            thumbColor={enabledPlan ? feature.custom.main : palette.faint}
          />
        </View>

        {open ? (
          <View style={styles.skillTree}>
            {plan.plan.skills.map((skill) => (
              <View key={skill.name} style={styles.skillTreeRow}>
                <View style={styles.treeLine} />
                <UIText variant="caption" tone="muted">
                  二级 · {customPlanMetricLabel(skill.metric ?? plan.plan.metric)} · {skill.name}
                </UIText>
              </View>
            ))}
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
                  onAddCustomSkill(planId, draft);
                  setSkillDrafts((prev) => ({ ...prev, [planId]: '' }));
                }}
                style={styles.addSkillButton}
              >
                <UIText variant="caption" color={feature.custom.deep} style={{ fontWeight: '800' }}>添加</UIText>
              </Pressable>
            </View>
            <View style={styles.planActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => onOpenCustom(planId)}
                style={styles.smallAction}
              >
                <UIText variant="caption" color={feature.custom.deep} style={{ fontWeight: '700' }}>打开</UIText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => confirmDelete(plan)}
                style={[styles.smallAction, { backgroundColor: palette.dangerTint }]}
              >
                <UIText variant="caption" color={palette.danger} style={{ fontWeight: '700' }}>删除</UIText>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    );
  };

  const plans = customPlans.filter((item) => (item.plan.mode ?? 'recurring') === mode);

  return (
    <View style={styles.overlay}>
      <Pressable accessibilityRole="button" onPress={onClose} style={styles.backdrop} />
      <Surface style={styles.sheet} padding={0} radiusValue={radius.xl}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <UIText variant="h2">清单管理 · {modeLabel}</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
              当前窗口：{modeLabel}清单，一级可折叠 / 可关闭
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
          {!isDeadline ? (
            <>
              <UIText variant="caption" tone="muted" style={styles.sectionLabel}>内置清单</UIText>
              {CATEGORY_TITLES.map(renderBuiltinCategory)}
            </>
          ) : null}

          <View style={styles.divider} />
          <UIText variant="caption" tone="muted" style={styles.sectionLabel}>
            {modeLabel}自定义清单
          </UIText>
          <UIText variant="caption" tone="faint" style={{ marginBottom: 6 }}>
            一级可折叠；展开后可管理二级清单。
          </UIText>
          {plans.length === 0 ? (
            <UIText variant="caption" tone="muted" style={{ marginBottom: 6 }}>
              还没有{modeLabel}自定义清单。
            </UIText>
          ) : (
            plans.map(renderCustomPlan)
          )}
        </ScrollView>
        <View style={styles.footer}>
          <View style={{ flexDirection: 'row', gap: 7 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setRootTitle('');
                setCreateMode('root');
              }}
              style={[styles.createButton, styles.footerButton, { borderColor: `${feature.custom.main}55` }]}
            >
              <UIText variant="caption" color={feature.custom.deep} style={{ fontWeight: '800' }}>
                ＋ 一级清单
              </UIText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={openChildCreate}
              style={[styles.createButton, styles.footerButton, { borderColor: `${feature.custom.main}55` }]}
            >
              <UIText variant="caption" color={feature.custom.deep} style={{ fontWeight: '800' }}>
                ＋ 二级清单
              </UIText>
            </Pressable>
          </View>
        </View>
      </Surface>

      <Sheet
        visible={createMode !== null}
        onClose={() => setCreateMode(null)}
        title={createMode === 'root' ? '新建一级清单' : '新建二级清单'}
        footer={
          <AppButton
            label={createMode === 'root' ? '创建一级清单' : '添加到一级清单'}
            fullWidth
            accent={feature.custom.main}
            onPress={() => {
              if (createMode === 'root') {
                const title = rootTitle.trim();
                if (!title) {
                  return;
                }
                const id = onCreateRoot(title);
                setRootTitle('');
                if (id) {
                  setCreateMode(null);
                  return;
                }
              } else {
                const name = childName.trim();
                if (!name || !childParent) {
                  return;
                }
                onCreateChild(childParent, name, childUnit.trim() || '次', childMetric);
              }
              setCreateMode(null);
            }}
          />
        }
      >
        {createMode === 'root' ? (
          <View>
            <UIText variant="caption" tone="muted" style={styles.formLabel}>一级标题</UIText>
            <TextInput
              value={rootTitle}
              onChangeText={setRootTitle}
              placeholder="例如：考研、健身、读书"
              placeholderTextColor={palette.faint}
              style={styles.formInput}
            />
            <UIText variant="caption" tone="faint" style={{ marginTop: 8, lineHeight: 17 }}>
              一级清单不区分类型；创建后再为它添加二级清单。
            </UIText>
          </View>
        ) : (
          <View>
            <UIText variant="caption" tone="muted" style={styles.formLabel}>放在哪个一级清单</UIText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {customPlans.map((plan) => {
                const active = childParent === plan.plan.id;
                return (
                  <Pressable
                    key={plan.plan.id ?? plan.plan.title}
                    onPress={() => setChildParent(plan.plan.id ?? '')}
                    style={[
                      styles.choiceChip,
                      active && { borderColor: feature.custom.main, backgroundColor: feature.custom.tint }
                    ]}
                  >
                    <UIText variant="caption" color={active ? feature.custom.deep : palette.muted}>
                      {plan.plan.title}
                    </UIText>
                  </Pressable>
                );
              })}
            </View>
            <UIText variant="caption" tone="muted" style={[styles.formLabel, { marginTop: 12 }]}>二级标题</UIText>
            <TextInput
              value={childName}
              onChangeText={setChildName}
              placeholder="例如：数学真题"
              placeholderTextColor={palette.faint}
              style={styles.formInput}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <View style={{ flex: 1 }}>
                <UIText variant="caption" tone="muted" style={styles.formLabel}>单位</UIText>
                <TextInput
                  value={childUnit}
                  onChangeText={setChildUnit}
                  placeholder="次"
                  placeholderTextColor={palette.faint}
                  style={styles.formInput}
                />
              </View>
              <View style={{ flex: 2 }}>
                <UIText variant="caption" tone="muted" style={styles.formLabel}>类型</UIText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                  {CUSTOM_PLAN_METRICS.map((item) => {
                    const active = childMetric === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        onPress={() => setChildMetric(item.key)}
                        style={[
                          styles.choiceChip,
                          active && { borderColor: feature.custom.main, backgroundColor: feature.custom.tint }
                        ]}
                      >
                        <UIText variant="caption" color={active ? feature.custom.deep : palette.muted}>
                          {item.label}
                        </UIText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
    elevation: 50,
    justifyContent: 'flex-end'
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(11, 14, 20, 0.42)'
  },
  sheet: {
    maxHeight: '86%',
    marginHorizontal: space.md,
    marginBottom: space.md,
    overflow: 'hidden',
    ...shadow.float
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    paddingBottom: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: palette.line
  },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceAlt
  },
  body: {
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.xl
  },
  footer: {
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
    paddingBottom: space.md,
    borderTopWidth: 1,
    borderTopColor: palette.line,
    backgroundColor: palette.surface
  },
  footerButton: { flex: 1, marginTop: 0 },
  formLabel: { marginBottom: 5, fontWeight: '700' },
  formInput: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
    color: palette.ink
  },
  choiceChip: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: palette.surfaceAlt
  },
  sectionLabel: {
    fontWeight: '800',
    marginBottom: 8
  },
  categoryGroup: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 2,
    marginBottom: 8,
    backgroundColor: palette.surface
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: 4
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: palette.line
  },
  treeLine: {
    width: 10,
    height: 1,
    backgroundColor: palette.line,
    marginLeft: 2
  },
  divider: {
    height: 1,
    backgroundColor: palette.line,
    marginTop: 10,
    marginBottom: 12
  },
  customPlanCard: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.md,
    backgroundColor: palette.surfaceAlt,
    padding: 9,
    marginBottom: 7
  },
  customTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7
  },
  customTitleButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0
  },
  skillTree: {
    marginTop: 5,
    marginLeft: 37,
    gap: 4
  },
  skillTreeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  addSkillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4
  },
  skillInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 11,
    color: palette.ink,
    backgroundColor: palette.surface
  },
  addSkillButton: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: palette.surface
  },
  planActions: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 5
  },
  smallAction: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: palette.surface
  },
  createButton: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.md,
    paddingVertical: 9,
    alignItems: 'center',
    marginTop: 2,
    marginBottom: 4,
    backgroundColor: 'transparent'
  }
});
