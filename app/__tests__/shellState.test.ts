import { INITIAL_TAB, TABS, tabGlyph, tabLabel, type Tab } from '../src/navigation/shellState';

describe('底部导航', () => {
  test('固定为 今日 / 日历 / 统计 / 我的', () => {
    expect(TABS.map((item) => item.label)).toEqual(['今日', '日历', '统计', '我的']);
    expect(TABS.map((item) => item.key)).toEqual(['today', 'calendar', 'stats', 'profile']);
    expect(INITIAL_TAB).toBe('today');
    expect(TABS[0]?.key).toBe(INITIAL_TAB);
  });

  test('每个 tab 都有图标与标题，且不再出现「清单」「洞察」', () => {
    for (const item of TABS) {
      expect(item.glyph.length).toBeGreaterThan(0);
      expect(tabLabel(item.key)).toBe(item.label);
      expect(tabGlyph(item.key)).toBe(item.glyph);
    }
    const labels = TABS.map((item) => item.label);
    expect(labels).not.toContain('清单');
    expect(labels).not.toContain('洞察');
  });

  test('位置语义：日历在中间，统计替代洞察', () => {
    const keys = TABS.map((item) => item.key as Tab);
    expect(keys[1]).toBe('calendar');
    expect(keys[2]).toBe('stats');
    expect(keys[3]).toBe('profile');
  });

  test('模块不持久化、不发起请求', () => {
    const source = require('fs').readFileSync(
      require('path').join(__dirname, '../src/navigation/shellState.ts'),
      'utf8'
    ) as string;
    expect(source).not.toContain('AsyncStorage');
    expect(source).not.toContain('localStorage');
    expect(source).not.toContain('fetch(');
  });
});
