import React, { useEffect, useState } from 'react';
import { Alert, AppState, BackHandler, Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  createCheckCategory,
  createDefaultUnits,
  removeChecksLogs,
  removeSetLogs,
  toggleCheckDone,
  type CheckCategory,
  type CheckLogs,
  type CheckSet,
  type CheckUnits
} from '../model/checkUnit';
import type { Statistic } from '../model/statistic';
import {
  loadCheckLogs,
  loadCheckUnits,
  saveCheckLogs,
  saveCheckUnits
} from '../check/checkUnitStore';
import { loadStatistics, saveStatistics } from '../check/statisticStore';
import {
  loadCalendarSyncState,
  saveCalendarSyncState,
  type CalendarSyncState
} from '../calendar/calendarSyncStore';
import { runCalendarSync, type CalendarSyncOutcome } from '../calendar/runCalendarSync';
import { clearCalendarEvents, isCalendarSyncSupported } from '../native/CalendarModule';
import { AiCheckSetPanel } from '../features/checks/AiCheckSetPanel';
import { CalendarPage } from '../features/checks/CalendarPage';
import { CheckSetEditor } from '../features/checks/CheckSetEditor';
import { CheckSetManager } from '../features/checks/CheckSetManager';
import { StatisticsPage } from '../features/checks/StatisticsPage';
import { TodayPage } from '../features/checks/TodayPage';
import { ProfilePanel } from '../features/profile/ProfilePanel';
import { AvatarFrameView } from '../components/AvatarFrameView';
import type { CheckSnapshot, CheckStore } from '../check/checkStore';
import type { SportStore } from '../sport/sportStore';
import { TABS, tabGlyph, tabLabel, type Tab } from '../navigation/shellState';
import { businessToday } from '../model/waterGoal';
import { AppAvatar, IconBadge, Surface, UIText } from '../ui/primitives';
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

type EditorRoute =
  | { kind: 'create'; categoryId?: string }
  | { kind: 'edit'; setId: string }
  | { kind: 'ai'; categoryId?: string };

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
  const accent = feature.custom.main;
  const [snapshot, setSnapshot] = useState<CheckSnapshot>(store.getSnapshot());
  const [tab, setTab] = useState<Tab>('today');
  const [units, setUnits] = useState<CheckUnits>(() => createDefaultUnits());
  const [logs, setLogs] = useState<CheckLogs>({});
  const [statistics, setStatistics] = useState<Statistic[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [editorRoute, setEditorRoute] = useState<EditorRoute | null>(null);
  const [calendarState, setCalendarState] = useState<CalendarSyncState>({ enabled: false });
  const calendarSupported = isCalendarSyncSupported();
  const today = businessToday();

  useEffect(() => {
    const unsubscribe = store.subscribe(setSnapshot);
    void store.load();
    return unsubscribe;
  }, [store]);

  useEffect(() => {
    void (async () => {
      const [nextUnits, nextLogs, nextStatistics] = await Promise.all([
        loadCheckUnits(),
        loadCheckLogs(),
        loadStatistics()
      ]);
      setUnits(nextUnits);
      setLogs(nextLogs);
      setStatistics(nextStatistics);
      setLoaded(true);
    })();
    void loadCalendarSyncState().then(setCalendarState);
  }, []);

  // 首次加载完成后再落盘，避免用空状态覆盖本地数据。
  useEffect(() => {
    if (loaded) {
      void saveCheckUnits(units);
    }
  }, [units, loaded]);

  useEffect(() => {
    if (loaded) {
      void saveCheckLogs(logs);
    }
  }, [logs, loaded]);

  useEffect(() => {
    if (loaded) {
      void saveStatistics(statistics);
    }
  }, [statistics, loaded]);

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
        Alert.alert('已开启', `已把 ${outcome.total} 条今日临时项写入系统日历的「checkism 待办」。`);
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
  }, [units, calendarState.enabled, calendarSupported]);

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

  const toggleCheck = (checkId: string, day: string): void => {
    setLogs((prev) => toggleCheckDone(prev, checkId, day));
  };

  const saveSet = (set: CheckSet): void => {
    const previous = units.sets.find((item) => item.id === set.id);
    setUnits((prev) => {
      const exists = prev.sets.some((item) => item.id === set.id);
      return {
        ...prev,
        sets: exists
          ? prev.sets.map((item) => (item.id === set.id ? set : item))
          : [...prev.sets, set]
      };
    });
    if (previous) {
      const kept = new Set(set.checks.map((check) => check.id));
      const removed = previous.checks
        .filter((check) => !kept.has(check.id))
        .map((check) => check.id);
      if (removed.length > 0) {
        setLogs((prev) => removeChecksLogs(prev, removed));
      }
    }
    setEditorRoute(null);
    setManagerOpen(false);
    if (!previous) {
      setTab('today');
    }
  };

  const deleteSet = (setId: string): void => {
    const target = units.sets.find((item) => item.id === setId);
    if (!target) {
      return;
    }
    setUnits((prev) => ({ ...prev, sets: prev.sets.filter((item) => item.id !== setId) }));
    setLogs((prev) => removeSetLogs(target, prev));
    setEditorRoute(null);
    setManagerOpen(false);
  };

  const toggleSet = (setId: string, enabled: boolean): void => {
    setUnits((prev) => ({
      ...prev,
      sets: prev.sets.map((item) => (item.id === setId ? { ...item, enabled } : item))
    }));
  };

  const createCategory = (name: string, icon: string): void => {
    const category = createCheckCategory(name, icon);
    setUnits((prev) => ({ ...prev, categories: [...prev.categories, category] }));
  };

  const updateCategory = (category: CheckCategory): void => {
    setUnits((prev) => ({
      ...prev,
      categories: prev.categories.map((item) => (item.id === category.id ? category : item))
    }));
  };

  const deleteCategory = (categoryId: string): void => {
    setUnits((prev) => {
      const remaining = prev.categories.filter((item) => item.id !== categoryId);
      if (remaining.length === 0) {
        return prev;
      }
      const fallbackId = remaining[0]?.id ?? '';
      return {
        categories: remaining,
        sets: prev.sets.map((set) =>
          set.categoryId === categoryId ? { ...set, categoryId: fallbackId } : set
        )
      };
    });
  };

  const openManager = (): void => setManagerOpen(true);

  const startCreateSet = (categoryId?: string): void => {
    setManagerOpen(false);
    setEditorRoute({ kind: 'create', ...(categoryId ? { categoryId } : {}) });
  };

  const startEditSet = (setId: string): void => {
    setManagerOpen(false);
    setEditorRoute({ kind: 'edit', setId });
  };

  const startAiCreate = (): void => {
    setManagerOpen(false);
    setEditorRoute({ kind: 'ai' });
  };

  // Android 返回键：先关管理弹层 / 编辑页，避免直接退出 App。
  useEffect(() => {
    if (Platform.OS !== 'android' || (editorRoute === null && !managerOpen)) {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (managerOpen) {
        setManagerOpen(false);
        return true;
      }
      setEditorRoute(null);
      return true;
    });
    return () => subscription.remove();
  }, [editorRoute, managerOpen]);

  const editingSet =
    editorRoute?.kind === 'edit'
      ? units.sets.find((item) => item.id === editorRoute.setId) ?? null
      : null;

  const headerTitle = editorRoute
    ? editorRoute.kind === 'ai'
      ? 'AI 生成 check 集'
      : editorRoute.kind === 'edit'
        ? '编辑 check 集'
        : '新建 check 集'
    : tabLabel(tab);
  const headerIcon = editorRoute
    ? editorRoute.kind === 'ai'
      ? '✨'
      : '✎'
    : tabGlyph(tab);
  const showGear = editorRoute === null && tab !== 'profile';

  return (
    <View style={styles.root}>
      {editorRoute === null ? (
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <IconBadge icon={headerIcon} accent={accent} size={28} />
            <UIText variant="h2" style={{ fontSize: 18, lineHeight: 22 }} numberOfLines={1}>
              {headerTitle}
            </UIText>
          </View>
          <View style={styles.headerRight}>
            {showGear ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="管理 check 集"
                onPress={openManager}
                style={({ pressed }) => [styles.settingsButton, pressed && { opacity: 0.7 }]}
              >
                <UIText variant="bodyStrong" tone="muted">
                  ⚙
                </UIText>
              </Pressable>
            ) : null}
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
        {editorRoute === null ? (
          <>
            {tab === 'today' ? (
              <TodayPage
                units={units}
                logs={logs}
                today={today}
                onToggleCheck={toggleCheck}
                onOpenManager={openManager}
                onCreateSet={() => startCreateSet()}
              />
            ) : null}
            {tab === 'calendar' ? (
              <CalendarPage
                units={units}
                logs={logs}
                today={today}
                onToggleCheck={toggleCheck}
                onOpenManager={openManager}
                onCreateSet={() => startCreateSet()}
              />
            ) : null}
            {tab === 'stats' ? (
              <StatisticsPage
                statistics={statistics}
                today={today}
                onChange={setStatistics}
              />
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
          </>
        ) : editorRoute.kind === 'ai' ? (
          <AiCheckSetPanel
            units={units}
            {...(editorRoute.categoryId ? { defaultCategoryId: editorRoute.categoryId } : {})}
            authToken={authToken}
            isGuest={isGuest}
            onNeedLogin={() => {
              setEditorRoute(null);
              setTab('profile');
            }}
            onCreate={saveSet}
            onCancel={() => setEditorRoute(null)}
          />
        ) : editorRoute.kind === 'edit' ? (
          editingSet ? (
            <CheckSetEditor
              units={units}
              editing={editingSet}
              onSave={saveSet}
              onCancel={() => setEditorRoute(null)}
              onDelete={(set) => deleteSet(set.id)}
            />
          ) : (
            <View style={styles.missing}>
              <UIText variant="body" tone="muted">
                这个 check 集已经被删除了。
              </UIText>
              <Pressable accessibilityRole="button" onPress={() => setEditorRoute(null)}>
                <UIText variant="bodyStrong" color={accent} style={{ marginTop: 10 }}>
                  返回
                </UIText>
              </Pressable>
            </View>
          )
        ) : (
          <CheckSetEditor
            units={units}
            editing={null}
            {...(editorRoute.categoryId ? { defaultCategoryId: editorRoute.categoryId } : {})}
            onSave={saveSet}
            onCancel={() => setEditorRoute(null)}
          />
        )}
      </View>

      {editorRoute === null ? (
        <View style={styles.tabs} testID="bottom-tabs">
          {TABS.map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setTab(item.key)}
                style={({ pressed }) => [styles.tab, pressed && { opacity: 0.65 }]}
              >
                <View style={[styles.tabIcon, active && { backgroundColor: palette.brandTint }]}>
                  <UIText
                    variant="bodyStrong"
                    color={active ? palette.brand : palette.faint}
                    style={{ fontSize: 16 }}
                  >
                    {item.glyph}
                  </UIText>
                </View>
                <UIText
                  variant="caption"
                  color={active ? palette.brand : palette.muted}
                  style={{ fontWeight: active ? '700' : '500' }}
                >
                  {item.label}
                </UIText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {managerOpen ? (
        <CheckSetManager
          units={units}
          logs={logs}
          today={today}
          onToggleSet={toggleSet}
          onEditSet={startEditSet}
          onCreateSet={() => startCreateSet()}
          onAiCreate={startAiCreate}
          onDeleteSet={deleteSet}
          onCreateCategory={createCategory}
          onUpdateCategory={updateCategory}
          onDeleteCategory={deleteCategory}
          onClose={() => setManagerOpen(false)}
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
  bannerWrap: { paddingHorizontal: space.xl, paddingTop: 10 },
  banner: { paddingVertical: 9, paddingHorizontal: 12 },
  body: { flex: 1, minHeight: 0, marginTop: 6 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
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
