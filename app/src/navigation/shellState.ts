// 导航：条目 / 日历 / 清单集 / 统计 / 我的。

export type Tab = 'items' | 'calendar' | 'sets' | 'stats' | 'profile';

export interface TabMeta {
  key: Tab;
  label: string;
  glyph: string;
}

export const TABS: readonly TabMeta[] = [
  { key: 'items', label: '条目', glyph: '☑' },
  { key: 'calendar', label: '日历', glyph: '▦' },
  { key: 'sets', label: '清单集', glyph: '☰' },
  { key: 'stats', label: '统计', glyph: '▤' },
  { key: 'profile', label: '我的', glyph: '◉' }
];

export const INITIAL_TAB: Tab = 'items';

export function tabLabel(tab: Tab): string {
  return TABS.find((item) => item.key === tab)?.label ?? '条目';
}

export function tabGlyph(tab: Tab): string {
  return TABS.find((item) => item.key === tab)?.glyph ?? '☑';
}
