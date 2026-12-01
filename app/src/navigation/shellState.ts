// 导航：今日 / 日历 / 统计 / 我的。
// 「清单」不再是独立 tab：check 集在今日与日历里直接展示，管理入口放在页头。

export type Tab = 'today' | 'calendar' | 'stats' | 'profile';

export interface TabMeta {
  key: Tab;
  label: string;
  glyph: string;
}

export const TABS: readonly TabMeta[] = [
  { key: 'today', label: '今日', glyph: '☀' },
  { key: 'calendar', label: '日历', glyph: '▦' },
  { key: 'stats', label: '统计', glyph: '▤' },
  { key: 'profile', label: '我的', glyph: '◉' }
];

export const INITIAL_TAB: Tab = 'today';

export function tabLabel(tab: Tab): string {
  return TABS.find((item) => item.key === tab)?.label ?? '今日';
}

export function tabGlyph(tab: Tab): string {
  return TABS.find((item) => item.key === tab)?.glyph ?? '☀';
}
