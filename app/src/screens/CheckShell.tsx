import React, { useEffect, useState } from 'react';
import { Alert, AppState, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { loadCustomPlanStates, saveCustomPlanStates } from '../check/customPlanStore';
import {
  loadEnabledCategories,
  saveEnabledCategories,
  type EnabledCategories
} from '../check/categorySettingsStore';
import { CheckSettingsPanel } from '../features/settings/CheckSettingsPanel';
import {
  loadCalendarSyncState,
  saveCalendarSyncState,
  type CalendarSyncState
} from '../calendar/calendarSyncStore';
import { runCalendarSync, type CalendarSyncOutcome } from '../calendar/runCalendarSync';
import { clearCalendarEvents, isCalendarSyncSupported } from '../native/CalendarModule';
import {
  customPeriodLabel,
  createCustomPlanState,
  customSeriesNeeds,
  type CustomPlan,
  type CustomPlanState,
  type CustomSkill
} from '../model/customPlan';
import { ChildCreatePanel } from '../features/custom/ChildCreatePanel';
import { CustomPanel } from '../features/custom/CustomPanel';
import { RootCreatePanel } from '../features/custom/RootCreatePanel';
import { metricPalette } from '../features/custom/metricStyle';
import type { CheckSnapshot, CheckStore } from '../check/checkStore';
import type { Tab } from '../navigation/shellState';
import { ProfilePanel } from '../features/profile/ProfilePanel';
import { AvatarFrameView } from '../components/AvatarFrameView';
import { DataPage } from './DataPage';
import { DailyPage } from './DailyPage';
import type { SportStore } from '../sport/sportStore';
import { formatMonthDay } from '../shared/format';
import { businessToday } from '../model/waterGoal';
import { AppAvatar, AppButton, IconBadge, Pill, Surface, UIText } from '../ui/primitives';
import { palette, radius, shadow, space, useTheme } from '../ui/theme';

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

type CreateState = { level: 'root' | 'child'; parentId: string };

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
  onSync,
  onOpenSystem,
  authToken
}: CheckShellProps): React.JSX.Element {
  const { feature } = useTheme();
  const [snapshot, setSnapshot] = useState<CheckSnapshot>(store.getSnapshot());
  const [tab, setTab] = useState<Tab>('daily');
  const [customPlans, setCustomPlans] = useState<CustomPlanState[]>([]);
  const [activeCustomId, setActiveCustomId] = useState('');
  const [creating, setCreating] = useState<CreateState | null>(null);
  const [customSkill, setCustomSkill] = useState('');
  const [startEditing, setStartEditing] = useState(false);
  const [startIterating, setStartIterating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [enabledCategories, setEnabledCategories] = useState<EnabledCategories>({});
  const [calendarState, setCalendarState] = useState<CalendarSyncState>({ enabled: false });
  const calendarSupported = isCalendarSyncSupported();

  useEffect(() => {
    void loadCalendarSyncState().then(setCalendarState);
  }, []);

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
    void loadEnabledCategories().then(setEnabledCategories);
  }, []);

  const applyCalendarOutcome = (outcome: CalendarSyncOutcome): void => {
    if (outcome.status === 'ok') {
      setCalendarState((prev) => ({
        ...prev,
        lastSyncAt: outcome.at,
        lastSummary: {
          created: outcome.created,
          updated: outcome.updated,
          deleted: outcome.deleted,
          total: outcome.total
        },
        lastError: undefined
      }));
      return;
    }
    if (outcome.status === 'failed') {
      setCalendarState((prev) => ({ ...prev, lastError: outcome.message }));
    }
  };

  const syncCalendarNow = async (): Promise<void> => {
    applyCalendarOutcome(await runCalendarSync());
  };

  const toggleCalendarSync = (next: boolean): void => {
    if (!calendarSupported) {
      Alert.alert('华为日历', '当前平台不支持写入系统日历，请在 Android 手机上使用。');
      return;
    }
    void (async () => {
      if (!next) {
        await saveCalendarSyncState({ ...calendarState, enabled: false });
        setCalendarState((prev) => ({ ...prev, enabled: false }));
        const deleted = await clearCalendarEvents().catch(() => 0);
        Alert.alert('已关闭日历同步', `已清理 ${deleted} 条「checkism 待办」事件。`);
        return;
      }
      await saveCalendarSyncState({ ...calendarState, enabled: true });
      setCalendarState((prev) => ({ ...prev, enabled: true }));
      const outcome = await runCalendarSync({ force: true });
      if (outcome.status === 'denied') {
        await saveCalendarSyncState({ ...calendarState, enabled: false });
        setCalendarState((prev) => ({ ...prev, enabled: false }));
        Alert.alert('需要日历权限', '请在系统设置的权限里允许 checkism 读写日历，再重新开启。');
        return;
      }
      applyCalendarOutcome(outcome);
      if (outcome.status === 'ok') {
        Alert.alert('已开启', `已把 ${outcome.total} 条待办写入系统日历的「checkism 待办」。`);
        return;
      }
      Alert.alert('同步失败', outcome.status === 'failed' ? outcome.message : '请稍后重试。');
    })();
  };

  const syncCalendarManually = (): void => {
    void (async () => {
      const outcome = await runCalendarSync();
      applyCalendarOutcome(outcome);
      if (outcome.status === 'ok') {
        Alert.alert(
          '同步完成',
          `当前 ${outcome.total} 条待办（新增 ${outcome.created}、更新 ${outcome.updated}、删除 ${outcome.deleted}）。`
        );
        return;
      }
      if (outcome.status === 'denied') {
        Alert.alert('需要日历权限', '请在系统设置里允许 checkism 读写日历。');
        return;
      }
      if (outcome.status === 'failed') {
        Alert.alert('同步失败', outcome.message);
      }
    })();
  };

  const clearCalendarManually = (): void => {
    Alert.alert('清除日历事件', '将删除「checkism 待办」日历里的全部事件。', [
      { text: '取消', style: 'cancel' },
      {
        text: '清除',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const deleted = await clearCalendarEvents().catch(() => 0);
            await saveCalendarSyncState({ enabled: calendarState.enabled });
            setCalendarState((prev) => ({ ...prev, lastSyncAt: undefined, lastSummary: undefined }));
            Alert.alert('已清除', `删除了 ${deleted} 条事件。`);
          })();
        }
      }
    ]);
  };

  const calendarLastSyncLabel = ((): string => {
    const summary = calendarState.lastSummary;
    if (!summary) {
      return calendarState.lastError ? `上次失败：${calendarState.lastError}` : '';
    }
    const at = calendarState.lastSyncAt ? new Date(calendarState.lastSyncAt) : null;
    const valid = at !== null && !Number.isNaN(at.getTime());
    const time = valid
      ? `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
      : '';
    const base = `已同步 ${summary.total} 条${time ? ` · ${time}` : ''}`;
    return calendarState.lastError ? `${base}（上次失败：${calendarState.lastError}）` : base;
  })();

  useEffect(() => {
    if (!calendarState.enabled || !calendarSupported) {
      return;
    }
    const timer = setTimeout(() => {
      void syncCalendarNow();
    }, 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customPlans, calendarState.enabled, calendarSupported]);

  useEffect(() => {
    if (!calendarSupported) {
      return;
    }
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void runCalendarSync();
      }
    });
    return () => subscription.remove();
  }, [calendarSupported]);

  const isPlanEnabled = (id: string): boolean => enabledCategories[id] !== false;
  const enabledPlans = customPlans.filter((item) => isPlanEnabled(item.plan.id ?? ''));
  const activePlan =
    enabledPlans.find((item) => item.plan.id === activeCustomId) ?? enabledPlans[0] ?? null;
  const activeSkillDef =
    activePlan?.plan.skills.filter((item) => item.enabled !== false).find((item) => item.name === customSkill) ??
    activePlan?.plan.skills.filter((item) => item.enabled !== false)[0];
  const activePeriod =
    activePlan?.periodsBySkill[activeSkillDef?.name ?? ''] ??
    activeSkillDef?.period ??
    activePlan?.plan.period ??
    'day';

  useEffect(() => {
    if (activePlan && activeCustomId !== activePlan.plan.id) {
      setActiveCustomId(activePlan.plan.id ?? '');
    }
    if (!activePlan) {
      return;
    }
    const names = activePlan.plan.skills
      .filter((item) => item.enabled !== false)
      .map((item) => item.name);
    setCustomSkill((prev) => (names.includes(prev) ? prev : names[0] ?? ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlan?.plan.id, activeCustomId]);

  const togglePlan = (id: string, next: boolean): void => {
    const merged = { ...enabledCategories, [id]: next };
    setEnabledCategories(merged);
    void saveEnabledCategories(merged);
    if (!next && activeCustomId === id) {
      const fallback = customPlans.find(
        (item) => item.plan.id !== id && (merged[item.plan.id ?? ''] !== false)
      );
      setActiveCustomId(fallback?.plan.id ?? '');
    }
  };

  const enablePlan = (id: string): void => {
    if (!id || enabledCategories[id] !== false) {
      return;
    }
    const merged = { ...enabledCategories, [id]: true };
    setEnabledCategories(merged);
    void saveEnabledCategories(merged);
  };

  const updateCustomPlanState = (next: CustomPlanState): void => {
    setCustomPlans((prev) => {
      const exists = prev.some((item) => item.plan.id === next.plan.id);
      const merged = exists
        ? prev.map((item) => (item.plan.id === next.plan.id ? next : item))
        : [...prev, next];
      void saveCustomPlanStates(merged);
      return merged;
    });
    setActiveCustomId(next.plan.id ?? '');
    enablePlan(next.plan.id ?? '');
  };

  const patchCustomPlanState = (next: CustomPlanState): void => {
    setCustomPlans((prev) => {
      const merged = prev.map((item) => (item.plan.id === next.plan.id ? next : item));
      void saveCustomPlanStates(merged);
      return merged;
    });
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
  };

  const openCustomPlan = (id: string): void => {
    const target = customPlans.find((item) => item.plan.id === id);
    if (!target) {
      return;
    }
    setSettingsOpen(false);
    setCreating(null);
    setStartEditing(false);
    setStartIterating(false);
    setActiveCustomId(id);
    setCustomSkill(target.plan.skills[0]?.name ?? '');
    setTab('lists');
  };

  const editCustomPlan = (id: string): void => {
    openCustomPlan(id);
    setStartEditing(true);
  };

  const editCustomSkill = (id: string, skillName: string): void => {
    openCustomPlan(id);
    setCustomSkill(skillName);
    setStartEditing(true);
  };

  const iterateCustomPlan = (id: string, skillName?: string): void => {
    const target = customPlans.find((item) => item.plan.id === id);
    if (!target) {
      return;
    }
    setSettingsOpen(false);
    setCreating(null);
    setStartEditing(false);
    setStartIterating(false);
    setActiveCustomId(id);
    setCustomSkill(skillName ?? target.plan.skills[0]?.name ?? '');
    setTab('lists');
    setTimeout(() => setStartIterating(true), 30);
  };

  const startCreate = (level: 'root' | 'child', parentId?: string): void => {
    setSettingsOpen(false);
    setStartEditing(false);
    setStartIterating(false);
    setCreating({ level, parentId: parentId ?? customPlans[0]?.plan.id ?? '' });
    setTab('lists');
  };

  const createCustomRootPlan = (plan: CustomPlan): void => {
    const state = createCustomPlanState(plan);
    setCustomPlans((prev) => {
      const merged = [...prev, state];
      void saveCustomPlanStates(merged);
      return merged;
    });
    setActiveCustomId(state.plan.id ?? '');
    setCustomSkill(state.plan.skills[0]?.name ?? '');
    enablePlan(state.plan.id ?? '');
    setCreating(null);
    setTab('lists');
  };

  const buildSkillState = (target: CustomPlanState, skill: CustomSkill): CustomPlanState => {
    const itemProgress = { ...target.itemProgress };
    const itemTargets = { ...target.itemTargets };
    for (const series of skill.series) {
      customSeriesNeeds(series).forEach((need, index) => {
        const key = `${series.id}_${index + 1}`;
        itemProgress[key] = itemProgress[key] ?? 0;
        itemTargets[key] = itemTargets[key] ?? need;
      });
    }
    return {
      ...target,
      plan: { ...target.plan, skills: [...target.plan.skills, skill] },
      itemProgress,
      itemTargets,
      targetsBySkill: {
        ...target.targetsBySkill,
        [skill.name]:
          skill.metric === 'limit' ? Math.max(1, skill.series[0]?.end ?? 1) : 1
      },
      periodsBySkill: {
        ...target.periodsBySkill,
        [skill.name]: skill.period ?? target.plan.period ?? 'day'
      }
    };
  };

  const createCustomChildSkill = (planId: string, skill: CustomSkill): void => {
    const target = customPlans.find((item) => item.plan.id === planId);
    if (!target) {
      return;
    }
    const next = buildSkillState(target, skill);
    updateCustomPlanState(next);
    setCustomSkill(skill.name);
    setCreating(null);
    setTab('lists');
  };

  const toggleSkill = (planId: string, skillName: string, next: boolean): void => {
    setCustomPlans((prev) => {
      const merged = prev.map((item) =>
        item.plan.id === planId
          ? {
              ...item,
              plan: {
                ...item.plan,
                skills: item.plan.skills.map((skillItem) =>
                  skillItem.name === skillName ? { ...skillItem, enabled: next } : skillItem
                )
              }
            }
          : item
      );
      void saveCustomPlanStates(merged);
      return merged;
    });
  };

  const deleteSkill = (planId: string, skillName: string): void => {
    setCustomPlans((prev) => {
      const merged = prev.map((item) => {
        if (item.plan.id !== planId) {
          return item;
        }
        const targetSkill = item.plan.skills.find((skill) => skill.name === skillName);
        const seriesIds = new Set(targetSkill?.series.map((series) => series.id) ?? []);
        const itemProgress = { ...item.itemProgress };
        const itemTargets = { ...item.itemTargets };
        for (const key of Object.keys(itemProgress)) {
          const seriesId = key.slice(0, key.lastIndexOf('_'));
          if (seriesIds.has(seriesId)) {
            delete itemProgress[key];
            delete itemTargets[key];
          }
        }
        const dailyBySkill = { ...item.dailyBySkill };
        const targetsBySkill = { ...item.targetsBySkill };
        const periodsBySkill = { ...item.periodsBySkill };
        delete dailyBySkill[skillName];
        delete targetsBySkill[skillName];
        delete periodsBySkill[skillName];
        return {
          ...item,
          plan: {
            ...item.plan,
            skills: item.plan.skills.filter((skill) => skill.name !== skillName)
          },
          itemProgress,
          itemTargets,
          dailyBySkill,
          targetsBySkill,
          periodsBySkill
        };
      });
      void saveCustomPlanStates(merged);
      return merged;
    });
    if (customSkill === skillName) {
      const plan = customPlans.find((item) => item.plan.id === planId);
      const fallback = plan?.plan.skills.find((skill) => skill.name !== skillName)?.name ?? '';
      setCustomSkill(fallback);
    }
  };

  const addCustomSkill = (planId: string, rawName: string): void => {
    const name = rawName.trim();
    const target = customPlans.find((item) => item.plan.id === planId);
    if (!name || !target || target.plan.skills.some((item) => item.name === name)) {
      return;
    }
    const seriesId = `skill_${Date.now().toString(36)}`;
    const skill: CustomSkill = {
      name,
      icon: '🎯',
      unit: '次',
      metric: 'exceed',
      period: target.plan.period ?? 'day',
      series: [
        {
          id: seriesId,
          name,
          desc: `完成「${name}」累计达到 {need} 次`,
          icon: '🎯',
          start: 1,
          end: 5,
          steps: 5,
          pointsStart: 10,
          pointsEnd: 50,
          object: name,
          method: '先完成一次，再记录并复盘',
          actions: ['完成 1 次', '记录完成情况', '复盘 1 个问题'],
          verify: '完成 1 次并留下记录'
        }
      ]
    };
    const next = buildSkillState(target, skill);
    updateCustomPlanState(next);
    setActiveCustomId(planId);
    setCustomSkill(name);
    setSettingsOpen(false);
    setTab('lists');
  };

  const switchTab = (next: Tab): void => {
    if (next === 'lists') {
      setCreating(null);
    }
    setTab(next);
  };
  const goRecord = (): void => setTab('lists');

  const today = businessToday();
  const openPlan = activePlan;
  const headerIcon =
    tab === 'daily'
      ? '☀'
      : tab === 'data'
        ? '▤'
        : tab === 'profile'
          ? '◉'
          : creating
            ? '✨'
            : openPlan?.plan.icon ?? '✨';
  const headerName =
    tab === 'daily'
      ? '今日'
      : tab === 'data'
        ? '洞察'
        : tab === 'profile'
          ? '我的'
          : creating
            ? creating.level === 'root'
              ? '新建清单'
              : '新建二级清单'
            : openPlan?.plan.title ?? '清单';
  const headerSubtitle =
    tab === 'daily'
      ? '按清单汇总今日事项'
      : tab === 'lists'
        ? creating
          ? '统一模板 · 四种类型 · 可选截止日期'
          : openPlan
            ? `${activeSkillDef?.name ?? openPlan.plan.title} · ${customPeriodLabel(activePeriod)}`
            : '统一清单'
        : '';
  const headerPalette = metricPalette(activeSkillDef?.metric ?? openPlan?.plan.metric);
  const headerAccent = creating ? palette.brand : headerPalette.main;
  const listsEmpty = customPlans.length === 0;
  const allClosed = !listsEmpty && enabledPlans.length === 0;

  const emptyState = listsEmpty ? (
    <PageLikeScroll>
      <Surface tone="soft" style={styles.emptyCard}>
        <IconBadge icon="✨" accent={feature.custom.main} size={52} />
        <UIText variant="h2" style={{ marginTop: 14 }}>
          还没有清单
        </UIText>
        <UIText variant="body" tone="muted" align="center" style={{ marginTop: 6, lineHeight: 21 }}>
          所有清单使用同一套模板：{'\n'}超过 / 限额 / 单一完成 / 多形式，{'\n'}可设按天/周/月周期与可选截止日期。
        </UIText>
        <AppButton
          label="＋ 新建清单"
          accent={feature.custom.main}
          onPress={() => startCreate('root')}
          fullWidth
          style={{ marginTop: 18 }}
        />
        <AppButton
          label="打开清单管理"
          variant="ghost"
          accent={feature.custom.main}
          onPress={() => setSettingsOpen(true)}
          fullWidth
          style={{ marginTop: 8 }}
        />
      </Surface>
    </PageLikeScroll>
  ) : null;

  const closedState = allClosed ? (
    <PageLikeScroll>
      <Surface tone="soft" style={styles.emptyCard}>
        <IconBadge icon="☰" accent={palette.brand} size={52} />
        <UIText variant="h2" style={{ marginTop: 14 }}>
          所有清单已关闭
        </UIText>
        <UIText variant="body" tone="muted" align="center" style={{ marginTop: 6 }}>
          打开「清单管理」，开启需要的清单。
        </UIText>
        <AppButton
          label="打开清单管理"
          accent={palette.brand}
          onPress={() => setSettingsOpen(true)}
          style={{ marginTop: 18, alignSelf: 'stretch' }}
        />
      </Surface>
    </PageLikeScroll>
  ) : null;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <IconBadge icon={headerIcon} accent={headerAccent} size={28} />
          <UIText variant="h2" style={{ fontSize: 18, lineHeight: 22 }} numberOfLines={1}>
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

      {tab === 'lists' || tab === 'daily' ? (
        <View style={styles.dateRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <UIText variant="h1" numberOfLines={1}>
              {formatMonthDay(today)}
            </UIText>
            <UIText variant="caption" color={headerAccent} style={{ marginTop: 3, fontWeight: '700' }}>
              {headerSubtitle}
            </UIText>
          </View>
          <Pill label={isGuest ? '游客' : '已登录'} accent={isGuest ? palette.muted : palette.success} dot />
        </View>
      ) : null}

      {snapshot.errorMessage ? (
        <View style={styles.bannerWrap}>
          <Surface
            tone="soft"
            style={[styles.banner, { borderColor: `${palette.danger}33`, backgroundColor: palette.dangerTint }]}
          >
            <UIText variant="small" color={palette.danger}>{snapshot.errorMessage}</UIText>
          </Surface>
        </View>
      ) : null}
      {snapshot.notice ? (
        <View style={styles.bannerWrap}>
          <Surface
            tone="soft"
            style={[styles.banner, { borderColor: `${palette.success}33`, backgroundColor: palette.successTint }]}
          >
            <UIText variant="small" color={palette.success}>{snapshot.notice}</UIText>
          </Surface>
        </View>
      ) : null}

      <View style={styles.body}>
        {tab === 'lists' ? (
          creating?.level === 'root' ? (
            <RootCreatePanel
              authToken={authToken}
              isGuest={isGuest}
              onNeedLogin={() => setTab('profile')}
              onCreate={createCustomRootPlan}
              onCancel={() => setCreating(null)}
            />
          ) : creating?.level === 'child' ? (
            <ChildCreatePanel
              plans={customPlans}
              parentId={creating.parentId}
              authToken={authToken}
              isGuest={isGuest}
              onNeedLogin={() => setTab('profile')}
              onSelectParent={(id) => setCreating((prev) => (prev ? { ...prev, parentId: id } : prev))}
              onCreate={createCustomChildSkill}
              onCancel={() => setCreating(null)}
            />
          ) : (
            <>
              {enabledPlans.length > 0 ? (
                <>
                  <View style={styles.planGrid}>
                    {enabledPlans.map((item) => {
                      const active = item.plan.id === openPlan?.plan.id;
                      return (
                        <Pressable
                          key={item.plan.id ?? item.plan.title}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            setActiveCustomId(item.plan.id ?? '');
                            setCustomSkill(item.plan.skills[0]?.name ?? '');
                          }}
                          style={[
                            styles.planCard,
                            {
                              borderColor: active ? feature.custom.main : palette.line,
                              backgroundColor: active ? feature.custom.wash : palette.surface
                            }
                          ]}
                        >
                          <IconBadge icon={item.plan.icon} accent={feature.custom.main} size={32} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <UIText variant="bodyStrong" numberOfLines={1}>{item.plan.title}</UIText>
                            <UIText variant="caption" color={feature.custom.main} numberOfLines={1} style={{ marginTop: 2 }}>
                              {item.plan.skills.length} 个二级
                            </UIText>
                            <UIText variant="caption" tone="faint" numberOfLines={1} style={{ marginTop: 1 }}>
                              {item.plan.deadline ? `截止 ${item.plan.deadline.slice(5)}` : '未设截止日期'}
                            </UIText>
                          </View>
                          {active ? <View style={[styles.planActiveDot, { backgroundColor: feature.custom.main }]} /> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="新建清单"
                    onPress={() => startCreate('root')}
                    style={styles.addPlanRow}
                  >
                    <UIText variant="caption" color={palette.brand} style={{ fontWeight: '800' }}>
                      ＋ 新建清单
                    </UIText>
                  </Pressable>
                </>
              ) : null}
              {openPlan ? (
                <CustomPanel
                  tab="today"
                  state={openPlan}
                  onChangeState={updateCustomPlanState}
                  skill={customSkill}
                  onChangeSkill={setCustomSkill}
                  authToken={authToken}
                  isGuest={isGuest}
                  onNeedLogin={() => setTab('profile')}
                  onOpenSettings={() => setSettingsOpen(true)}
                  startEditing={startEditing}
                  startIterating={startIterating}
                />
              ) : (
                emptyState ?? closedState
              )}
            </>
          )
        ) : null}

        {tab === 'daily' ? (
          <DailyPage
            plans={enabledPlans}
            onChangePlan={updateCustomPlanState}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        ) : null}

        {tab === 'data' ? (
          openPlan ? (
            <DataPage
              state={openPlan}
              onChangeState={patchCustomPlanState}
              skill={customSkill}
              onChangeSkill={setCustomSkill}
              authToken={authToken}
              isGuest={isGuest}
              onGoRecord={goRecord}
            />
          ) : (
            emptyState ?? closedState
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
            calendar={{
              enabled: calendarState.enabled,
              supported: calendarSupported,
              lastSyncLabel: calendarLastSyncLabel
            }}
            onToggleCalendar={toggleCalendarSync}
            onSyncCalendar={syncCalendarManually}
            onClearCalendar={clearCalendarManually}
          />
        ) : null}
      </View>

      <View style={styles.tabs} testID="bottom-tabs">
        {(
          [
            ['daily', '今日', '☀'],
            ['lists', '清单', '☰'],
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
              <UIText
                variant="caption"
                color={active ? palette.brand : palette.muted}
                style={{ fontWeight: active ? '700' : '500' }}
              >
                {label}
              </UIText>
            </Pressable>
          );
        })}
      </View>

      {settingsOpen ? (
        <CheckSettingsPanel
          plans={customPlans}
          enabled={enabledCategories}
          onToggle={togglePlan}
          onToggleSkill={toggleSkill}
          onOpen={openCustomPlan}
          onEditPlan={editCustomPlan}
          onEditSkill={editCustomSkill}
          onDeleteSkill={deleteSkill}
          onIteratePlan={(id) => iterateCustomPlan(id)}
          onIterateSkill={(id, name) => iterateCustomPlan(id, name)}
          onDelete={deleteCustomPlan}
          onCreate={startCreate}
          onAddSkill={addCustomSkill}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
    </View>
  );
}

function PageLikeScroll({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.emptyScroll}>{children}</ScrollView>;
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
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1, minWidth: 0 },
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
  bannerWrap: { paddingHorizontal: space.xl, paddingTop: 10 },
  banner: { paddingVertical: 9, paddingHorizontal: 12 },
  body: { flex: 1, minHeight: 0, marginTop: 6 },
  planGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    paddingHorizontal: space.xl,
    paddingTop: 4,
    paddingBottom: 2
  },
  planCard: {
    flexBasis: '48%',
    flexGrow: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    padding: 10,
    ...shadow.card
  },
  addPlanRow: {
    marginHorizontal: space.xl,
    marginTop: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: `${palette.brand}55`,
    backgroundColor: `${palette.brand}0A`,
    borderRadius: radius.pill,
    alignItems: 'center',
    paddingVertical: 8
  },
  planActiveDot: { width: 7, height: 7, borderRadius: 4 },
  emptyScroll: { paddingHorizontal: space.xl, paddingTop: 30, paddingBottom: 30 },
  emptyCard: { alignItems: 'center', paddingVertical: 30 },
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
