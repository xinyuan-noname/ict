import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { checklistOf, checklistsOf, CHECKLIST_METRICS } from '../check/checklistRegistry';
import { ENGLISH_SKILLS, type EnglishSkill } from '../model/englishChecklist';
import { loadCustomPlanStates, saveCustomPlanStates } from '../check/customPlanStore';
import { loadEnabledLists, saveEnabledLists, type EnabledLists } from '../check/checkSettingsStore';
import {
  loadEnabledCategories,
  saveEnabledCategories,
  type EnabledCategories
} from '../check/categorySettingsStore';
import { CheckSettingsPanel } from '../features/settings/CheckSettingsPanel';
import type { CustomPlan, CustomPlanMode, CustomPlanState } from '../model/customPlan';
import { ChildCreatePanel } from '../features/custom/ChildCreatePanel';
import { RootCreatePanel } from '../features/custom/RootCreatePanel';
import { createCustomPlanState, customSeriesNeeds, type CustomSkill } from '../model/customPlan';
import type { CheckSnapshot, CheckStore } from '../check/checkStore';
import type { Category, ListKey, Tab } from '../navigation/shellState';
import { panelsOf } from '../features/registry';
import { ProfilePanel } from '../features/profile/ProfilePanel';
import { AvatarFrameView } from '../components/AvatarFrameView';
import { DataPage } from './DataPage';
import { DailyPage } from './DailyPage';
import type { SportStore } from '../sport/sportStore';
import { formatMonthDay } from '../shared/format';
import { businessToday } from '../model/waterGoal';
import { AppAvatar, AppButton, IconBadge, Pill, Segmented, Surface, UIText } from '../ui/primitives';
import { palette, radius, shadow, space, useTheme } from '../ui/theme';

const CATEGORY_OPTIONS: { key: Category; label: string; icon: string }[] = [
  { key: 'health', label: '生活', icon: '🏡' },
  { key: 'learning', label: '英语', icon: '📖' }
];

export interface CheckShellProps {
  store: CheckStore;
  isGuest: boolean;
  displayName: string;
  avatarUrl?: string;
  avatarFrameUrl?: string;
  onUpgrade?: () => void;
  onExit: () => void;
  onOpenRewards?: () => void;
  pointsBalance?: number;
  sportStore?: SportStore;
  onSync?: () => void;
  onOpenSystem?: () => void;
  authToken?: string;
}

export function CheckShell({
  store,
  isGuest,
  displayName,
  avatarUrl,
  avatarFrameUrl,
  onUpgrade,
  onExit,
  onOpenRewards,
  pointsBalance,
  sportStore,
  onSync,
  onOpenSystem,
  authToken
}: CheckShellProps): React.JSX.Element {
  const { feature } = useTheme();
  const [snapshot, setSnapshot] = useState<CheckSnapshot>(store.getSnapshot());
  const [tab, setTab] = useState<Tab>('check');
  const [category, setCategory] = useState<Category>('health');
  const [list, setList] = useState<ListKey>('water');
  const [englishSkill, setEnglishSkill] = useState<EnglishSkill>('reading');
  const [customPlans, setCustomPlans] = useState<CustomPlanState[]>([]);
  const [activeCustomId, setActiveCustomId] = useState('');
  const [creatingCustomMode, setCreatingCustomMode] = useState<CustomPlanMode | null>(null);
  const [creatingCustomLevel, setCreatingCustomLevel] = useState<'root' | 'child'>('root');
  const [creatingChildParentId, setCreatingChildParentId] = useState('');
  const [customSkill, setCustomSkill] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [enabledLists, setEnabledLists] = useState<EnabledLists>({});
  const [enabledCategories, setEnabledCategories] = useState<EnabledCategories>({});

  useEffect(() => {
    const unsubscribe = store.subscribe(setSnapshot);
    void store.load();
    return unsubscribe;
  }, [store]);

  useEffect(() => {
    void loadCustomPlanStates().then((states) => {
      setCustomPlans(states);
      if (states[0]) {
        setActiveCustomId(states[0].plan.id ?? '');
        setCustomSkill(states[0].plan.skills[0]?.name ?? '');
      }
    });

    // 一次性迁移：此前版本默认全部开启，升级后统一回到「全部关闭」。
    // 用户后续在清单管理中开启的选择会正常保留。
    const initMenus = async (): Promise<void> => {
      const marker = await AsyncStorage.getItem('local.menusClosedDefault.v1');
      if (!marker) {
        await saveEnabledLists({});
        await saveEnabledCategories({});
        await AsyncStorage.setItem('local.menusClosedDefault.v1', '1');
        setEnabledLists({});
        setEnabledCategories({});
        return;
      }
      const [lists, categories] = await Promise.all([loadEnabledLists(), loadEnabledCategories()]);
      setEnabledLists(lists);
      setEnabledCategories(categories);
    };
    void initMenus();
  }, []);

  const isListEnabled = (key: ListKey): boolean => enabledLists[key] === true;
  const isCategoryEnabled = (key: string): boolean => enabledCategories[key] === true;
  const enabledEnglishSkills: EnglishSkill[] = ENGLISH_SKILLS.filter((item) =>
    isCategoryEnabled(`english:${item.key}`)
  ).map((item) => item.key);
  const toggleCategory = (key: string, next: boolean): void => {
    const merged = { ...enabledCategories, [key]: next };
    setEnabledCategories(merged);
    void saveEnabledCategories(merged);
  };
  const enableCustomCategory = (id: string): void => {
    if (!id || enabledCategories[id] === true) {
      return;
    }
    const merged = { ...enabledCategories, [id]: true };
    setEnabledCategories(merged);
    void saveEnabledCategories(merged);
  };
  const enabledChecklists = (next: Category): ListKey[] =>
    checklistsOf(next)
      .filter((item) =>
        item.key === 'english'
          ? enabledEnglishSkills.length > 0
          : isListEnabled(item.key)
      )
      .map((item) => item.key);

  useEffect(() => {
    if (enabledEnglishSkills.length > 0 && !enabledEnglishSkills.some((item) => item === englishSkill)) {
      const first = enabledEnglishSkills[0];
      if (first) {
        setEnglishSkill(first);
      }
    }
    // enabledCategories 是二级开关的持久化来源。
  }, [enabledCategories, englishSkill]);

  useEffect(() => {
    const available = enabledChecklists(category);
    if (available.length > 0 && !available.includes(list)) {
      setList(available[0] ?? list);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, enabledLists, list]);

  const toggleList = (key: ListKey, next: boolean): void => {
    const merged = { ...enabledLists, [key]: next };
    setEnabledLists(merged);
    void saveEnabledLists(merged);
  };

  const deleteCustomPlan = (id: string): void => {
    const next = customPlans.filter((item) => item.plan.id !== id);
    setCustomPlans(next);
    void saveCustomPlanStates(next);
    if (activeCustomId === id) {
      setActiveCustomId(next[0]?.plan.id ?? '');
      setCustomSkill(next[0]?.plan.skills[0]?.name ?? '');
    }
    setSettingsOpen(false);
    if (category === 'custom' && next.length === 0) {
      setCategory('health');
      setList(enabledChecklists('health')[0] ?? 'water');
    }
  };

  const updateCustomPlanState = (next: CustomPlanState): void => {
    setCreatingCustomMode(null);
    setCustomPlans((prev) => {
      const exists = prev.some((item) => item.plan.id === next.plan.id);
      const merged = exists
        ? prev.map((item) => (item.plan.id === next.plan.id ? next : item))
        : [...prev, next];
      void saveCustomPlanStates(merged);
      return merged;
    });
    setActiveCustomId(next.plan.id ?? '');
    setCustomSkill(next.plan.skills[0]?.name ?? '');
    enableCustomCategory(next.plan.id ?? '');
    if (next.plan.mode === 'deadline') {
      setTab('deadline');
      setCategory('custom');
      setList('custom');
    } else {
      setTab('check');
      setCategory('custom');
      setList('custom');
    }
  };

  const patchCustomPlanState = (next: CustomPlanState): void => {
    setCustomPlans((prev) => {
      const merged = prev.map((item) => (item.plan.id === next.plan.id ? next : item));
      void saveCustomPlanStates(merged);
      return merged;
    });
  };

  const startCreateCustom = (mode: CustomPlanMode, level: 'root' | 'child' = 'root'): void => {
    const candidates = customPlans.filter((item) => (item.plan.mode ?? 'recurring') === mode);
    setSettingsOpen(false);
    setCreatingCustomMode(mode);
    setCreatingCustomLevel(level);
    setCreatingChildParentId(candidates[0]?.plan.id ?? '');
    setActiveCustomId(level === 'child' ? candidates[0]?.plan.id ?? '' : '');
    setCategory('custom');
    setList('custom');
    setTab(mode === 'deadline' ? 'deadline' : 'check');
  };

  const openCustomPlan = (id: string): void => {
    const target = customPlans.find((item) => item.plan.id === id);
    if (!target) {
      return;
    }
    setSettingsOpen(false);
    setCreatingCustomMode(null);
    setActiveCustomId(id);
    setCustomSkill(target.plan.skills[0]?.name ?? '');
    setCategory('custom');
    setList('custom');
    setTab(target.plan.mode === 'deadline' ? 'deadline' : 'check');
  };

  const addCustomSkill = (planId: string, rawName: string): void => {    const name = rawName.trim();
    const target = customPlans.find((item) => item.plan.id === planId);
    if (!name || !target || target.plan.skills.some((item) => item.name === name)) {
      return;
    }
    const seriesId = `skill_${Date.now().toString(36)}`;
    const skill: CustomSkill = {
      name,
      icon: '🎯',
      unit: '次',
      series: [
        {
          id: seriesId,
          name: name,
          desc: `完成「${name}」累计达到 {need} 次`,
          icon: '🎯',
          start: 1,
          end: 5,
          steps: 5,
          pointsStart: 10,
          pointsEnd: 50
        }
      ]
    };
    const rebuilt = createCustomPlanState({
      ...target.plan,
      skills: [...target.plan.skills, skill]
    });
    updateCustomPlanState({
      ...rebuilt,
      itemProgress: { ...rebuilt.itemProgress, ...target.itemProgress },
      itemTargets: { ...rebuilt.itemTargets, ...target.itemTargets },
      dailyBySkill: { ...rebuilt.dailyBySkill, ...target.dailyBySkill },
      targetsBySkill: { ...rebuilt.targetsBySkill, ...target.targetsBySkill },
      periodsBySkill: { ...rebuilt.periodsBySkill, ...target.periodsBySkill }
    });
  };

  const createCustomRootPlan = (plan: CustomPlan): void => {
    const state = createCustomPlanState(plan);
    updateCustomPlanState(state);
    enableCustomCategory(state.plan.id ?? '');
    setCreatingCustomMode(null);
    setCreatingCustomLevel('root');
    setSettingsOpen(false);
    setActiveCustomId(state.plan.id ?? '');
    setCustomSkill(state.plan.skills[0]?.name ?? '');
    setCategory('custom');
    setList('custom');
    setTab(state.plan.mode === 'deadline' ? 'deadline' : 'check');
  };

  const createCustomChildSkill = (planId: string, skill: CustomSkill): void => {
    const target = customPlans.find((item) => item.plan.id === planId);
    if (!target) {
      return;
    }
    const itemProgress = { ...target.itemProgress };
    const itemTargets = { ...target.itemTargets };
    for (const series of skill.series) {
      customSeriesNeeds(series).forEach((need, index) => {
        const key = `${series.id}_${index + 1}`;
        itemProgress[key] = itemProgress[key] ?? 0;
        itemTargets[key] = itemTargets[key] ?? need;
      });
    }
    updateCustomPlanState({
      ...target,
      plan: { ...target.plan, skills: [...target.plan.skills, skill] },
      itemProgress,
      itemTargets
    });
    setCreatingCustomMode(null);
    setCreatingCustomLevel('root');
    setSettingsOpen(false);
    setActiveCustomId(planId);
    setCustomSkill(skill.name);
    setCategory('custom');
    setList('custom');
    setTab(target.plan.mode === 'deadline' ? 'deadline' : 'check');
  };

  // 切分类只回落清单，不劫持当前页签，也不丢二级记忆（NAV-03/07）。
  const switchCategory = (next: Category): void => {
    setCategory(next);
    setList(enabledChecklists(next)[0] ?? checklistsOf(next)[0]?.key ?? 'water');
  };
  const today = businessToday();
  const activeCustomMode: CustomPlanMode = tab === 'deadline' ? 'deadline' : 'recurring';
  const enabledCustomPlans = customPlans.filter((item) => isCategoryEnabled(item.plan.id ?? 'custom'));
  const enabledDeadlinePlans = enabledCustomPlans.filter((item) => item.plan.mode === 'deadline');
  const customPlanState =
    creatingCustomMode === activeCustomMode
      ? null
      : enabledCustomPlans.find(
          (item) => item.plan.id === activeCustomId && (item.plan.mode ?? 'recurring') === activeCustomMode
        ) ??
        enabledCustomPlans.find((item) => (item.plan.mode ?? 'recurring') === activeCustomMode) ??
        null;
  const checkPanelVisible =
    creatingCustomMode === 'recurring' ||
    (category === 'custom'
      ? customPlanState !== null
      : isCategoryEnabled(category) && enabledChecklists(category).length > 0);
  const closedMenus = (
    <View style={styles.menuEmpty}>
      <IconBadge icon="☰" accent={palette.brand} size={52} />
      <UIText variant="h2" style={{ marginTop: 14 }}>
        所有清单已关闭
      </UIText>
      <UIText variant="body" tone="muted" style={{ marginTop: 6, textAlign: 'center' }}>
        打开「清单管理」，按需开启一级分类和二级清单。
      </UIText>
      <AppButton
        label="打开清单管理"
        accent={palette.brand}
        onPress={() => setSettingsOpen(true)}
        style={{ marginTop: 18, alignSelf: 'stretch' }}
      />
    </View>
  );
  const isDeadlinePlan = customPlanState?.plan.mode === 'deadline';
  const customCategoryOption = {
    key: 'custom' as Category,
    label: customPlanState?.plan.title ?? '新建清单',
    icon: customPlanState?.plan.icon ?? '✨'
  };
  const categoryOptions: { key: Category; label: string; icon: string }[] = [
    ...CATEGORY_OPTIONS.filter((item) => isCategoryEnabled(item.key)),
    ...(isDeadlinePlan || !isCategoryEnabled(customPlanState?.plan.id ?? 'custom') ? [] : [customCategoryOption])
  ];

  useEffect(() => {
    if (creatingCustomMode) {
      return;
    }
    const categoryKey = category === 'custom' ? customPlanState?.plan.id ?? 'custom' : category;
    if (isCategoryEnabled(categoryKey)) {
      return;
    }
    const next: Category = isCategoryEnabled('health')
      ? 'health'
      : isCategoryEnabled('learning')
        ? 'learning'
        : 'custom';
    setCategory(next);
    setList(enabledChecklists(next)[0] ?? checklistsOf(next)[0]?.key ?? 'water');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabledCategories, category, customPlanState?.plan.id, creatingCustomMode]);
  const activeChecklist = checklistOf(list);
  const activeMetric = CHECKLIST_METRICS[activeChecklist.metric];
  const activeSkill = ENGLISH_SKILLS.find((item) => item.key === englishSkill);
  const customSkillDef = customPlanState?.plan.skills.find((item) => item.name === customSkill);
  useEffect(() => {
    if (!customPlanState) {
      return;
    }
    const names = customPlanState.plan.skills.map((item) => item.name);
    setCustomSkill((prev) => (names.includes(prev) ? prev : names[0] ?? ''));
  }, [customPlanState?.plan.id]);
  const headerIcon =
    tab === 'daily'
      ? '☀'
      : tab === 'deadline' && !isDeadlinePlan
        ? '⏳'
        : list === 'english'
          ? activeSkill?.icon ?? activeChecklist.icon
          : list === 'custom'
            ? customSkillDef?.icon ?? customPlanState?.plan.icon ?? activeChecklist.icon
            : activeChecklist.icon;
  const headerName =
    tab === 'daily'
      ? '今日'
      : tab === 'deadline' && !isDeadlinePlan
        ? '截止清单'
        : list === 'english'
          ? activeSkill?.label ?? activeChecklist.name
          : list === 'custom'
            ? customSkillDef?.name ?? customPlanState?.plan.title ?? activeChecklist.name
            : activeChecklist.name;
  const activeColor =
    tab === 'daily' ? feature.custom : tab === 'deadline' && !isDeadlinePlan ? feature.custom : feature[list];
  const isCheckTab = tab === 'check' || tab === 'deadline';
  const goRecord = (): void => {
    if (isDeadlinePlan) {
      setCategory('custom');
      setList('custom');
      setTab('deadline');
      return;
    }
    setTab('check');
  };
  const switchTab = (next: Tab): void => {
    if (next === 'daily') {
      setCreatingCustomMode(null);
      setTab('daily');
      return;
    }
    if (next === 'deadline') {
      setCreatingCustomMode(null);
      setCategory('custom');
      setList('custom');
      setTab('deadline');
      return;
    }
    if (next === 'check') {
      setCreatingCustomMode(null);
      if (list === 'custom' && isDeadlinePlan) {
        setCategory('health');
        setList(enabledChecklists('health')[0] ?? 'water');
      }
    }
    setTab(next);
  };
  const panels = panelsOf(list);
  useEffect(() => {
    if (tab === 'check' && category === 'custom' && isDeadlinePlan) {
      setTab('deadline');
    }
  }, [tab, category, isDeadlinePlan]);
  const context = {
    snapshot,
    store,
    sportStore,
    isGuest,
    englishSkill,
    enabledEnglishSkills,
    onChangeEnglishSkill: setEnglishSkill,
    customPlanState,
    onChangeCustomPlanState: updateCustomPlanState,
    customMode: activeCustomMode,
    customSkill,
    onChangeCustomSkill: setCustomSkill,
    authToken,
    onOpenProfile: () => setTab('profile'),
    onGoRecord: goRecord
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <IconBadge icon={headerIcon} accent={activeColor.main} size={28} />
          <UIText variant="h2" style={{ fontSize: 18, lineHeight: 22 }}>
            {headerName}
          </UIText>
        </View>
        <View style={styles.headerRight}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="清单管理"
            onPress={() => setSettingsOpen(true)}
            style={({ pressed }) => [styles.settingsButton, pressed && { opacity: 0.7 }]}
          >
            <UIText variant="bodyStrong" tone="muted">⚙</UIText>
          </Pressable>
          {onOpenRewards ? (
            <Pressable
              accessibilityRole="button"
              onPress={onOpenRewards}
              style={({ pressed }) => [styles.points, pressed && { opacity: 0.7 }]}
            >
              <UIText variant="caption">🏅</UIText>
              <UIText variant="caption" color={palette.brand} style={{ fontWeight: '700' }}>
                {pointsBalance === undefined ? '签到' : `${pointsBalance} 积分`}
              </UIText>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={() => setTab('profile')} hitSlop={6}>
            {avatarFrameUrl ? (
              <AvatarFrameView avatarUrl={avatarUrl} frameAssetUrl={avatarFrameUrl} size={40} />
            ) : (
              <AppAvatar uri={avatarUrl} name={displayName} size={36} accent={palette.brand} ring />
            )}
          </Pressable>
        </View>
      </View>

      {isCheckTab || tab === 'daily' ? (
        <View style={styles.dateRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <UIText variant="h1" numberOfLines={1}>
              {formatMonthDay(today)}
            </UIText>
            <UIText
              variant="caption"
              color={tab === 'daily' ? feature.custom.main : activeMetric.color}
              style={{ marginTop: 3, fontWeight: '700' }}
            >
              {tab === 'daily'
                ? '按二级清单汇总今日事项'
                : creatingCustomMode
                  ? creatingCustomMode === 'deadline'
                    ? '新建截止性清单'
                    : '新建重复性清单'
                  : `${activeMetric.label} · ${activeMetric.hint}`}
            </UIText>
          </View>
          <Pill label={isGuest ? '游客' : '已登录'} accent={isGuest ? palette.muted : palette.success} dot />
        </View>
      ) : null}

      {tab === 'check' && !creatingCustomMode ? (
        <>
          <Segmented
            options={categoryOptions}
            value={category}
            onChange={switchCategory}
            accent={palette.brand}
            style={styles.category}
          />
          {category === 'health' ? (
          <View style={styles.listRow}>
            {checklistsOf(category).filter((item) => isListEnabled(item.key)).map((item) => {
              const color = feature[item.key];
              const active = item.key === list;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityLabel={item.name}
                  accessibilityState={{ selected: active }}
                  onPress={() => setList(item.key)}
                  style={[
                    styles.listCard,
                    active && { backgroundColor: color.wash, borderColor: `${color.main}70` }
                  ]}
                >
                  <IconBadge icon={item.icon} accent={color.main} size={28} />
                  <UIText
                    variant="bodyStrong"
                    color={active ? color.deep : palette.ink}
                    style={{ fontSize: 14 }}
                  >
                    {item.name}
                  </UIText>
                  {active ? <View style={[styles.activeDot, { backgroundColor: color.main }]} /> : null}
                </Pressable>
              );
            })}
          </View>
          ) : null}
        </>
      ) : null}

      {snapshot.errorMessage ? (
        <View style={styles.bannerWrap}>
          <Surface
            tone="soft"
            style={[styles.banner, { borderColor: `${palette.danger}33`, backgroundColor: palette.dangerTint }]}
          >
            <UIText variant="small" color={palette.danger}>
              {snapshot.errorMessage}
            </UIText>
          </Surface>
        </View>
      ) : null}
      {snapshot.notice ? (
        <View style={styles.bannerWrap}>
          <Surface
            tone="soft"
            style={[styles.banner, { borderColor: `${palette.success}33`, backgroundColor: palette.successTint }]}
          >
            <UIText variant="small" color={palette.success}>
              {snapshot.notice}
            </UIText>
          </Surface>
        </View>
      ) : null}

      <View style={styles.body}>
        {tab === 'deadline' && enabledDeadlinePlans.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.deadlinePlanRow}
            style={styles.deadlinePlanScroll}
          >
            {customPlans
              .filter((item) => item.plan.mode === 'deadline' && isCategoryEnabled(item.plan.id ?? 'custom'))
              .map((item) => {
                const active = item.plan.id === customPlanState?.plan.id;
                const archived = Boolean(item.plan.archivedAt);
                return (
                  <Pressable
                    key={item.plan.id ?? item.plan.title}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setCreatingCustomMode(null);
                      setActiveCustomId(item.plan.id ?? '');
                      setCategory('custom');
                      setList('custom');
                    }}
                    style={[
                      styles.deadlinePlanChip,
                      active && { borderColor: palette.brand, backgroundColor: palette.brandTint },
                      archived && { opacity: 0.58 }
                    ]}
                  >
                    <UIText variant="caption">{archived ? '◷' : '↻'}</UIText>
                    <View style={{ minWidth: 0 }}>
                      <UIText variant="caption" numberOfLines={1} style={{ maxWidth: 130, fontWeight: active ? '700' : '500' }}>
                        {item.plan.title}
                      </UIText>
                      <UIText variant="caption" tone="faint" style={{ fontSize: 10 }}>
                        {item.plan.deadline ? `截止 ${item.plan.deadline}` : '未设截止日期'}
                      </UIText>
                    </View>
                    {archived ? (
                      <UIText variant="caption" tone="faint">已归档</UIText>
                    ) : null}
                  </Pressable>
                );
              })}
          </ScrollView>
        ) : null}
        {tab === 'check' ? (
          creatingCustomMode && creatingCustomLevel === 'root' ? (
            <RootCreatePanel
              mode={creatingCustomMode}
              authToken={authToken}
              isGuest={isGuest}
              onCreate={createCustomRootPlan}
              onCancel={() => {
                setCreatingCustomMode(null);
                setCreatingCustomLevel('root');
              }}
            />
          ) : creatingCustomMode && creatingCustomLevel === 'child' ? (
            <ChildCreatePanel
              plans={customPlans.filter((item) => (item.plan.mode ?? 'recurring') === creatingCustomMode)}
              parentId={creatingChildParentId}
              mode={creatingCustomMode}
              parentDeadline={customPlans.find((item) => item.plan.id === creatingChildParentId)?.plan.deadline}
              onChangeParentDeadline={(value) => {
                const parent = customPlans.find((item) => item.plan.id === creatingChildParentId);
                if (parent) {
                  patchCustomPlanState({ ...parent, plan: { ...parent.plan, deadline: value } });
                }
              }}
              authToken={authToken}
              isGuest={isGuest}
              onSelectParent={setCreatingChildParentId}
              onCreate={createCustomChildSkill}
              onCancel={() => {
                setCreatingCustomMode(null);
                setCreatingCustomLevel('root');
                setActiveCustomId(creatingChildParentId);
              }}
            />
          ) : checkPanelVisible ? (
            panels.Today(context)
          ) : (
            closedMenus
          )
        ) : null}
        {tab === 'deadline' ? (
          creatingCustomMode === 'deadline' && creatingCustomLevel === 'root' ? (
            <RootCreatePanel
              mode="deadline"
              authToken={authToken}
              isGuest={isGuest}
              onCreate={createCustomRootPlan}
              onCancel={() => {
                setCreatingCustomMode(null);
                setCreatingCustomLevel('root');
              }}
            />
          ) : creatingCustomMode === 'deadline' && creatingCustomLevel === 'child' ? (
            <ChildCreatePanel
              plans={customPlans.filter((item) => (item.plan.mode ?? 'recurring') === 'deadline')}
              parentId={creatingChildParentId}
              mode="deadline"
              parentDeadline={customPlans.find((item) => item.plan.id === creatingChildParentId)?.plan.deadline}
              onChangeParentDeadline={(value) => {
                const parent = customPlans.find((item) => item.plan.id === creatingChildParentId);
                if (parent) {
                  patchCustomPlanState({ ...parent, plan: { ...parent.plan, deadline: value } });
                }
              }}
              authToken={authToken}
              isGuest={isGuest}
              onSelectParent={setCreatingChildParentId}
              onCreate={createCustomChildSkill}
              onCancel={() => {
                setCreatingCustomMode(null);
                setCreatingCustomLevel('root');
                setActiveCustomId(creatingChildParentId);
              }}
            />
          ) : creatingCustomMode === 'deadline' || enabledDeadlinePlans.length > 0 ? (
            panels.Today(context)
          ) : (
            <View style={styles.deadlineEmpty}>
              <IconBadge icon="◷" accent={palette.brand} size={52} />
              <UIText variant="h2" style={{ marginTop: 14 }}>
                当前没有启用的截止清单
              </UIText>
              <UIText variant="body" tone="muted" style={{ marginTop: 6, textAlign: 'center' }}>
                截止清单的开关、创建和删除都在「清单管理」中完成。
              </UIText>
              <AppButton
                label="打开清单管理"
                accent={palette.brand}
                onPress={() => setSettingsOpen(true)}
                style={{ marginTop: 18, alignSelf: 'stretch' }}
              />
            </View>
          )
        ) : null}
        {tab === 'daily' ? (
          <DailyPage
            plans={enabledCustomPlans}
            water={snapshot}
            enabledLists={[
              ...(isCategoryEnabled('health') ? enabledChecklists('health') : []),
              ...(isCategoryEnabled('learning') ? enabledChecklists('learning') : [])
            ]}
            enabledEnglishSkills={enabledEnglishSkills}
            onChangePlan={updateCustomPlanState}
            onOpenList={(key) => {
              setCreatingCustomMode(null);
              if (key === 'english') {
                setCategory('learning');
                setList('english');
              } else {
                setCategory('health');
                setList(key);
              }
              setTab('check');
            }}
            onOpenRepeat={() => switchTab('check')}
            onOpenDeadline={() => switchTab('deadline')}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        ) : null}
        {tab === 'data' ? (
          checkPanelVisible ? (
            <DataPage
              checklist={list}
              isGuest={isGuest}
              englishSkill={englishSkill}
              enabledEnglishSkills={enabledEnglishSkills}
              onChangeEnglishSkill={setEnglishSkill}
              customPlanState={customPlanState}
              onChangeCustomPlanState={updateCustomPlanState}
              customMode={activeCustomMode}
              customSkill={customSkill}
              onChangeCustomSkill={setCustomSkill}
              authToken={authToken}
              waterSnapshot={snapshot}
              waterStore={store}
              sportStore={sportStore}
              onGoRecord={goRecord}
            />
          ) : (
            closedMenus
          )
        ) : null}
        {tab === 'profile' ? (
          <ProfilePanel
            snapshot={snapshot}
            store={store}
            isGuest={isGuest}
            displayName={displayName}
            avatarUrl={avatarUrl}
            avatarFrameUrl={avatarFrameUrl}
            onUpgrade={onUpgrade}
            onExit={onExit}
            onOpenRewards={onOpenRewards}
            onSync={onSync}
            onOpenSystem={onOpenSystem}
          />
        ) : null}
      </View>

      <View style={styles.tabs} testID="bottom-tabs">
        {(
          [
            ['check', '重复', '↻'],
            ['deadline', '截止', '◷'],
            ['daily', '今日', '☀'],
            ['data', '洞察', '▤'],
            ['profile', '我的', '◉']
          ] as [Tab, string, string][]
        ).map(([key, label, glyph]) => {
          const active = tab === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => switchTab(key)}
              style={({ pressed }) => [styles.tab, pressed && { opacity: 0.65 }]}
            >
              <View style={[styles.tabIcon, active && { backgroundColor: palette.brandTint }]}>
                <UIText variant="bodyStrong" color={active ? palette.brand : palette.faint} style={{ fontSize: 16 }}>
                  {glyph}
                </UIText>
              </View>
              <UIText variant="caption" color={active ? palette.brand : palette.muted} style={{ fontWeight: active ? '700' : '500' }}>
                {label}
              </UIText>
            </Pressable>
          );
        })}
      </View>

      {settingsOpen ? (
        <CheckSettingsPanel
          enabled={enabledLists}
          enabledCategories={enabledCategories}
          customPlans={customPlans}
          mode={activeCustomMode}
          onToggle={toggleList}
          onToggleCategory={toggleCategory}
          onOpenCustom={openCustomPlan}
          onDeleteCustom={deleteCustomPlan}
          onCreateCustom={startCreateCustom}
          onAddCustomSkill={addCustomSkill}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: palette.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xl,
    paddingTop: 12,
    paddingBottom: 4
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  settingsButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceAlt
  },
  points: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: space.xl,
    paddingTop: 14,
    paddingBottom: 2
  },
  category: { marginHorizontal: space.xl, marginTop: 12 },
  listRow: {
    marginTop: 12,
    paddingHorizontal: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    ...shadow.card
  },
  activeDot: { width: 7, height: 7, borderRadius: 4 },
  bannerWrap: { paddingHorizontal: space.xl, paddingTop: 10 },
  banner: { paddingVertical: 9, paddingHorizontal: 12 },
  body: { flex: 1, minHeight: 0, marginTop: 6 },
  deadlineEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
    paddingVertical: 32
  },
  menuEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
    paddingVertical: 32
  },
  deadlinePlanScroll: { flexGrow: 0, marginBottom: 6 },
  deadlinePlanRow: { paddingHorizontal: space.xl, gap: 7, paddingVertical: 2 },
  deadlinePlanChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  tabs: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: space.lg,
    marginTop: 4,
    marginBottom: Platform.OS === 'ios' ? 12 : 10,
    backgroundColor: palette.surface,
    borderRadius: 24,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: palette.line,
    ...shadow.float
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 3 },
  tabIcon: {
    width: 34,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center'
  }
});
