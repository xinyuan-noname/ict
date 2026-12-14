import React, { useEffect, useState } from 'react';
import { Alert, AppState, BackHandler, Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  categoryById,
  createDefaultItemsState,
  deleteSetWithItems,
  removeCategory,
  withItemDone,
  type Item,
  type ItemCategory,
  type ItemSet,
  type ItemsState
} from '../model/item';
import type { Statistic } from '../model/statistic';
import { loadItemsState, saveItemsState } from '../check/itemStore';
import { loadStatistics, saveStatistics } from '../check/statisticStore';
import {
  DEFAULT_VIEW_PREFS,
  loadViewPrefs,
  saveViewPrefs,
  type ViewPrefs
} from '../check/viewPrefsStore';
import {
  loadCalendarSyncState,
  saveCalendarSyncState,
  type CalendarSyncState
} from '../calendar/calendarSyncStore';
import { runCalendarSync, type CalendarSyncOutcome } from '../calendar/runCalendarSync';
import { clearCalendarEvents, isCalendarSyncSupported } from '../native/CalendarModule';
import { CategoryManager } from '../features/categories/CategoryManager';
import {
  CalendarSettingsSheet,
  SetSettingsSheet,
  StatsSettingsSheet
} from '../features/settings/PageSettingsSheets';
import { CalendarPage } from '../features/calendar/CalendarPage';
import { ItemsPage } from '../features/items/ItemsPage';
import { AiSetPanel } from '../features/sets/AiSetPanel';
import { SetsPage } from '../features/sets/SetsPage';
import { StatisticsPage } from '../features/stats/StatisticsPage';
import { ProfilePanel } from '../features/profile/ProfilePanel';
import { AvatarFrameView } from '../components/AvatarFrameView';
import type { CheckSnapshot, CheckStore } from '../check/checkStore';
import type { SportStore } from '../sport/sportStore';
import { TABS, tabLabel, type Tab } from '../navigation/shellState';
import { businessToday } from '../model/waterGoal';
import { AppAvatar, BrandMark, Surface, UIText } from '../ui/primitives';
import { palette, radius, shadow, space } from '../ui/theme';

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
  /** 当前登录方式；local 表示自托管本机账号。 */
  accountKind?: 'huawei' | 'wechat' | 'local';
  /** 当前连接的服务器地址，用于「我的」页展示。 */
  serverBaseUrl?: string;
}

type StatFocus = { statisticId: string; token: number };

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
  authToken,
  accountKind,
  serverBaseUrl
}: CheckShellProps): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<CheckSnapshot>(store.getSnapshot());
  const [tab, setTab] = useState<Tab>('items');
  const [itemsState, setItemsState] = useState<ItemsState>(() => createDefaultItemsState());
  const [statistics, setStatistics] = useState<Statistic[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [calendarSettingsOpen, setCalendarSettingsOpen] = useState(false);
  const [setSettingsOpen, setSetSettingsOpen] = useState(false);
  const [statsSettingsOpen, setStatsSettingsOpen] = useState(false);
  const [viewPrefs, setViewPrefs] = useState<ViewPrefs>(DEFAULT_VIEW_PREFS);
  const [aiOpen, setAiOpen] = useState(false);
  const [statFocus, setStatFocus] = useState<StatFocus | null>(null);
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
      const [nextItems, nextStatistics, nextPrefs] = await Promise.all([
        loadItemsState(),
        loadStatistics(),
        loadViewPrefs()
      ]);
      setItemsState(nextItems);
      setStatistics(nextStatistics);
      setViewPrefs(nextPrefs);
      setLoaded(true);
    })();
    void loadCalendarSyncState().then(setCalendarState);
  }, []);

  useEffect(() => {
    if (loaded) {
      void saveItemsState(itemsState);
    }
  }, [itemsState, loaded]);

  useEffect(() => {
    if (loaded) {
      void saveStatistics(statistics);
    }
  }, [statistics, loaded]);

  useEffect(() => {
    if (loaded) {
      void saveViewPrefs(viewPrefs);
    }
  }, [viewPrefs, loaded]);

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
        Alert.alert('已开启', `已把 ${outcome.total} 条有日期的条目写入系统日历的「checkism 待办」。`);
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
  }, [itemsState, calendarState.enabled, calendarSupported]);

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

  // Android 返回键：先关 AI / 分类弹层，避免直接退出 App。
  useEffect(() => {
    if (Platform.OS !== 'android' || (!aiOpen && !categoryOpen)) {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (categoryOpen) {
        setCategoryOpen(false);
        return true;
      }
      setAiOpen(false);
      return true;
    });
    return () => subscription.remove();
  }, [aiOpen, categoryOpen]);

  const saveItem = (item: Item): void => {
    const set = item.setId
      ? itemsState.sets.find((entry) => entry.id === item.setId)
      : undefined;
    const nextItem =
      set?.categoryId && !item.categoryIds.includes(set.categoryId)
        ? { ...item, categoryIds: [...item.categoryIds, set.categoryId] }
        : item;
    setItemsState((prev) => {
      const exists = prev.items.some((entry) => entry.id === nextItem.id);
      return {
        ...prev,
        items: exists
          ? prev.items.map((entry) => (entry.id === nextItem.id ? nextItem : entry))
          : [...prev.items, nextItem]
      };
    });
  };

  const addItems = (items: Item[]): void => {
    setItemsState((prev) => ({ ...prev, items: [...prev.items, ...items] }));
  };

  const deleteItem = (itemId: string): void => {
    setItemsState((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== itemId)
    }));
  };

  const toggleItem = (itemId: string, day: string): void => {
    setItemsState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId ? withItemDone(item, day, !item.doneDay) : item
      )
    }));
  };

  const saveSet = (set: ItemSet): void => {
    const previous = itemsState.sets.find((entry) => entry.id === set.id);
    setItemsState((prev) => {
      const exists = prev.sets.some((entry) => entry.id === set.id);
      const sets = exists
        ? prev.sets.map((entry) => (entry.id === set.id ? set : entry))
        : [...prev.sets, set];
      const items = prev.items.map((item) => {
        if (item.setId !== set.id) {
          return item;
        }
        let categoryIds = item.categoryIds.filter(
          (id) => id !== previous?.categoryId || id === set.categoryId
        );
        if (set.categoryId && !categoryIds.includes(set.categoryId)) {
          categoryIds = [...categoryIds, set.categoryId];
        }
        return { ...item, categoryIds };
      });
      return { ...prev, sets, items };
    });
  };

  const deleteSet = (setId: string): void => {
    setItemsState((prev) => deleteSetWithItems(prev, setId));
  };

  const saveCategory = (category: ItemCategory): void => {
    setItemsState((prev) => {
      const exists = prev.categories.some((entry) => entry.id === category.id);
      return {
        ...prev,
        categories: exists
          ? prev.categories.map((entry) => (entry.id === category.id ? category : entry))
          : [...prev.categories, category]
      };
    });
  };

  const deleteCategory = (categoryId: string): void => {
    setItemsState((prev) => ({
      ...prev,
      categories: prev.categories.filter((category) => category.id !== categoryId),
      sets: prev.sets.map((set) => {
        if (set.categoryId !== categoryId) {
          return set;
        }
        const next = { ...set };
        delete next.categoryId;
        return next;
      }),
      items: removeCategory(prev.items, categoryId)
    }));
  };

  const createAiSet = (set: ItemSet, items: Item[]): void => {
    setItemsState((prev) => ({
      ...prev,
      sets: [...prev.sets, set],
      items: [...prev.items, ...items]
    }));
    setAiOpen(false);
    setTab('sets');
  };

  const switchTab = (next: Tab): void => {
    setStatFocus(null);
    setTab(next);
  };

  const updateViewPrefs = (next: Partial<ViewPrefs>): void => {
    setViewPrefs((prev) => ({ ...prev, ...next }));
  };

  const toggleStatistic = (statisticId: string, enabled: boolean): void => {
    setStatistics((prev) =>
      prev.map((statistic) =>
        statistic.id === statisticId ? { ...statistic, enabled } : statistic
      )
    );
  };

  const categoryCounts = (() => {
    const counts: Record<string, number> = {};
    for (const item of itemsState.items) {
      for (const categoryId of item.categoryIds) {
        if (categoryById(itemsState, categoryId)) {
          counts[categoryId] = (counts[categoryId] ?? 0) + 1;
        }
      }
    }
    return counts;
  })();

  const showChrome = !aiOpen;
  const settingsLabel =
    tab === 'items'
      ? '管理类别'
      : tab === 'calendar'
        ? '日历设置'
        : tab === 'sets'
          ? '清单设置'
          : '统计设置';
  const openPageSettings = (): void => {
    if (tab === 'items') {
      setCategoryOpen(true);
    } else if (tab === 'calendar') {
      setCalendarSettingsOpen(true);
    } else if (tab === 'sets') {
      setSetSettingsOpen(true);
    } else if (tab === 'stats') {
      setStatsSettingsOpen(true);
    }
  };

  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={styles.ambient} accessible={false}>
        <View style={styles.haloBrand} />
        {tab === 'items' || tab === 'sets' || tab === 'profile' ? <View style={styles.haloAccent} /> : null}
      </View>
      {showChrome ? (
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <BrandMark size={36} />
            <View style={styles.titleBlock}>
              <UIText variant="label" tone="muted" style={styles.eyebrow} numberOfLines={1}>
                CHECK
              </UIText>
              <UIText variant="h1" style={styles.pageTitle} numberOfLines={1}>
                {tabLabel(tab)}
              </UIText>
            </View>
          </View>
          <View style={styles.headerRight}>
            {tab !== 'profile' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={settingsLabel}
                onPress={openPageSettings}
                hitSlop={6}
                style={({ pressed }) => [styles.settingsButton, pressed && { opacity: 0.7 }]}
              >
                <UIText variant="body" tone="muted" style={styles.settingsGlyph}>
                  ⚙
                </UIText>
              </Pressable>
            ) : null}
            {onOpenRewards ? (
              <Pressable
                accessibilityRole="button"
                onPress={onOpenRewards}
                hitSlop={4}
                style={({ pressed }) => [styles.points, pressed && { opacity: 0.7 }]}
              >
                <UIText variant="caption" color={palette.brand} style={{ fontSize: 11 }}>
                  ✦
                </UIText>
                <UIText variant="caption" color={palette.brand} style={{ fontWeight: '700' }}>
                  {pointsBalance === undefined ? '签到' : `${pointsBalance} 积分`}
                </UIText>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" onPress={() => switchTab('profile')} hitSlop={6}>
              {avatarFrameUrl ? (
                <AvatarFrameView avatarUrl={avatarUrl} frameAssetUrl={avatarFrameUrl} size={40} />
              ) : (
                <AppAvatar uri={avatarUrl} name={displayName} size={36} accent={palette.inkSoft} ring />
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
        {aiOpen ? (
          <AiSetPanel
            authToken={authToken}
            isGuest={isGuest}
            onNeedLogin={() => {
              setAiOpen(false);
              switchTab('profile');
            }}
            onCancel={() => setAiOpen(false)}
            onCreate={createAiSet}
          />
        ) : (
          <>
            {tab === 'items' ? (
              <ItemsPage
                state={itemsState}
                today={today}
                onSaveItem={saveItem}
                onDeleteItem={deleteItem}
                onToggleItem={toggleItem}
              />
            ) : null}
            {tab === 'calendar' ? (
              <CalendarPage
                state={itemsState}
                today={today}
                showCompleted={viewPrefs.calendarShowCompleted}
                showOverdue={viewPrefs.calendarShowOverdue}
                onToggleItem={toggleItem}
                onOpenItem={() => switchTab('items')}
                onSaveItem={saveItem}
              />
            ) : null}
            {tab === 'sets' ? (
              <SetsPage
                state={itemsState}
                today={today}
                showEnded={viewPrefs.showEndedSets}
                onSaveSet={saveSet}
                onDeleteSet={deleteSet}
                onSaveItem={saveItem}
                onAddItems={addItems}
                onDeleteItem={deleteItem}
                onToggleItem={toggleItem}
                onAiCreate={() => setAiOpen(true)}
              />
            ) : null}
            {tab === 'stats' ? (
              <StatisticsPage
                statistics={statistics}
                today={today}
                {...(statFocus ? { focus: statFocus } : {})}
                onFocusConsumed={() => setStatFocus(null)}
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
                accountKind={accountKind}
                serverBaseUrl={serverBaseUrl}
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
        )}
      </View>

      {showChrome ? (
        <View style={styles.tabs} testID="bottom-tabs">
          {TABS.map((item, index) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => switchTab(item.key)}
                style={({ pressed }) => [styles.tab, active && styles.tabActive, pressed && { opacity: 0.7 }]}
              >
                <View style={styles.tabIcon}>
                  <UIText
                    variant="caption"
                    color={active ? palette.brand : palette.muted}
                    style={styles.tabIndex}
                  >
                    {String(index + 1).padStart(2, '0')}
                  </UIText>
                </View>
                <UIText
                  variant="caption"
                  color={active ? palette.brand : palette.muted}
                  style={[styles.tabLabel, active && styles.tabLabelActive]}
                >
                  {item.label}
                </UIText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {categoryOpen ? (
        <CategoryManager
          categories={itemsState.categories}
          counts={categoryCounts}
          onSave={saveCategory}
          onDelete={deleteCategory}
          onClose={() => setCategoryOpen(false)}
        />
      ) : null}
      <CalendarSettingsSheet
        visible={calendarSettingsOpen}
        prefs={viewPrefs}
        onChange={updateViewPrefs}
        onClose={() => setCalendarSettingsOpen(false)}
      />
      <SetSettingsSheet
        visible={setSettingsOpen}
        prefs={viewPrefs}
        onChange={updateViewPrefs}
        onClose={() => setSetSettingsOpen(false)}
      />
      <StatsSettingsSheet
        visible={statsSettingsOpen}
        statistics={statistics}
        onToggle={toggleStatistic}
        onClose={() => setStatsSettingsOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: palette.canvas },
  ambient: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  haloBrand: {
    position: 'absolute',
    top: -120,
    right: -120,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: palette.brandHalo
  },
  haloAccent: {
    position: 'absolute',
    bottom: -150,
    left: -180,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: palette.accentHalo
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xl,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 10
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1, minWidth: 0 },
  titleBlock: { flex: 1, minWidth: 0 },
  eyebrow: { letterSpacing: 1.05, marginBottom: 1 },
  pageTitle: { letterSpacing: -0.4 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  settingsButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line
  },
  settingsGlyph: { fontSize: 17, lineHeight: 22 },
  points: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 7
  },
  bannerWrap: { paddingHorizontal: space.xl, paddingTop: 10 },
  banner: { paddingVertical: 9, paddingHorizontal: 12 },
  body: { flex: 1, minHeight: 0, marginTop: 4 },
  tabs: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: space.lg,
    marginTop: 2,
    marginBottom: Platform.OS === 'ios' ? 12 : 10,
    backgroundColor: palette.surface,
    borderRadius: 26,
    paddingVertical: 5,
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: palette.line,
    ...shadow.float
  },
  tab: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    marginHorizontal: 1,
    paddingVertical: 5,
    borderRadius: 19
  },
  tabActive: { backgroundColor: palette.brandTint },
  tabIcon: {
    width: 28,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center'
  },
  tabIndex: { fontSize: 10, lineHeight: 16, letterSpacing: 0.8, fontWeight: '700' },
  tabLabel: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  tabLabelActive: { fontWeight: '700' }
});
