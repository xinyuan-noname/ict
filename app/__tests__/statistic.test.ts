import {
  STATISTIC_PRESETS,
  createStatistic,
  hasStatisticRecord,
  normalizeStatistics,
  statisticGap,
  statisticKindLabel,
  statisticMet,
  statisticProgress,
  statisticStatusText,
  statisticStreak,
  statisticTrend,
  statisticValue,
  withStatisticValue,
  type Statistic
} from '../src/model/statistic';

function reach(records: Record<string, number>): Statistic {
  return {
    ...createStatistic({ name: '饮水', icon: '💧', unit: 'ml', kind: 'daily-reach', target: 2000 }),
    records
  };
}

function limit(records: Record<string, number>): Statistic {
  return {
    ...createStatistic({ name: '花销', icon: '💰', unit: '元', kind: 'daily-limit', target: 100 }),
    records
  };
}

describe('统计：每日达到型', () => {
  test('读数、进度、差距与状态文案', () => {
    const water = reach({ '2026-12-02': 1500 });
    expect(statisticValue(water, '2026-12-02')).toBe(1500);
    expect(statisticValue(water, '2026-12-01')).toBe(0);
    expect(statisticMet(water, '2026-12-02')).toBe(false);
    expect(statisticProgress(water, '2026-12-02')).toBeCloseTo(0.75);
    expect(statisticGap(water, '2026-12-02')).toBe(500);
    expect(statisticStatusText(water, '2026-12-02')).toBe('还差 500 ml');
    expect(statisticStatusText(water, '2026-12-01')).toBe('今天还没记录');
  });

  test('达到目标后达标，进度封顶 1', () => {
    const water = reach({ '2026-12-02': 2400 });
    expect(statisticMet(water, '2026-12-02')).toBe(true);
    expect(statisticProgress(water, '2026-12-02')).toBe(1);
    expect(statisticGap(water, '2026-12-02')).toBe(0);
    expect(statisticStatusText(water, '2026-12-02')).toBe('今日已达标');
  });

  test('0 不算达标；写入 0 等于删除当天记录', () => {
    const water = withStatisticValue(reach({}), '2026-12-02', 0);
    expect(statisticMet(water, '2026-12-02')).toBe(false);
    expect(hasStatisticRecord(water, '2026-12-02')).toBe(false);
  });
});

describe('统计：每日限额型', () => {
  test('不超过上限才算达标，超出会给出差额', () => {
    const spend = limit({ '2026-12-02': 120 });
    expect(statisticMet(spend, '2026-12-02')).toBe(false);
    expect(statisticGap(spend, '2026-12-02')).toBe(20);
    expect(statisticStatusText(spend, '2026-12-02')).toBe('超出 20 元');
    expect(statisticProgress(spend, '2026-12-02')).toBe(1);
  });

  test('额度内未超标，状态提示还剩多少', () => {
    const spend = limit({ '2026-12-02': 80 });
    expect(statisticMet(spend, '2026-12-02')).toBe(true);
    expect(statisticGap(spend, '2026-12-02')).toBe(0);
    expect(statisticStatusText(spend, '2026-12-02')).toBe('未超上限，还剩 20 元');
  });

  test('限额型 0 元不视为达标（需要有一次记录）', () => {
    expect(statisticMet(limit({}), '2026-12-02')).toBe(false);
    expect(statisticMet(limit({ '2026-12-02': 0 }), '2026-12-02')).toBe(false);
  });
});

describe('统计：连续与趋势', () => {
  test('连续达标从今天往前数；今天未记录时从昨天开始数', () => {
    const sport = {
      ...createStatistic({ name: '运动', unit: '分钟', kind: 'daily-reach', target: 30 }),
      records: {
        '2026-12-02': 30,
        '2026-12-01': 40,
        '2026-11-30': 30,
        '2026-11-28': 30
      }
    };
    expect(statisticStreak(sport, '2026-12-02')).toBe(3);
    expect(statisticStreak(sport, '2026-12-03')).toBe(3);
    expect(statisticStreak(sport, '2026-12-05')).toBe(0);
  });

  test('趋势返回最近 7 天，按时间正序', () => {
    const sport = {
      ...createStatistic({ name: '运动', unit: '分钟', kind: 'daily-reach', target: 30 }),
      records: { '2026-12-02': 30, '2026-12-01': 10 }
    };
    const trend = statisticTrend(sport, '2026-12-02', 7);
    expect(trend).toHaveLength(7);
    expect(trend.map((point) => point.day)).toEqual([
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02'
    ]);
    expect(trend[5]?.value).toBe(10);
    expect(trend[5]?.met).toBe(false);
    expect(trend[5]?.recorded).toBe(true);
    expect(trend[6]?.met).toBe(true);
    expect(trend[6]?.label).toBe('02');
    expect(trend[0]?.recorded).toBe(false);
  });

  test('写入新数值不修改原对象', () => {
    const water = reach({ '2026-12-01': 800 });
    const next = withStatisticValue(water, '2026-12-01', 1200);
    expect(next.records['2026-12-01']).toBe(1200);
    expect(water.records['2026-12-01']).toBe(800);
  });
});

describe('统计：创建与清洗', () => {
  test('常用模板覆盖饮水 / 运动 / 花销', () => {
    const names = STATISTIC_PRESETS.map((preset) => preset.name);
    expect(names).toEqual(expect.arrayContaining(['饮水', '运动', '花销']));
    expect(STATISTIC_PRESETS.find((preset) => preset.name === '花销')?.kind).toBe('daily-limit');
    expect(statisticKindLabel('daily-limit')).toBe('每日限额型');
    expect(statisticKindLabel('daily-reach')).toBe('每日达到型');
  });

  test('新建统计会补齐默认值与目标', () => {
    const statistic = createStatistic({ name: '  ', unit: '', kind: 'daily-reach', target: 0 });
    expect(statistic.name).toBe('未命名统计');
    expect(statistic.unit).toBe('次');
    expect(statistic.icon).toBe('📊');
    expect(statistic.target).toBe(1);
    expect(statistic.records).toEqual({});
  });

  test('清洗坏记录与未知类型', () => {
    const list = normalizeStatistics([
      { id: 'a', name: '饮水', unit: 'ml', kind: 'unknown', target: 12.6, records: { '2026-12-02': 2000, bad: 3, '2026-12-01': 0 } },
      { name: '', unit: 'ml' },
      { name: '运动', target: 'x', records: 'bad' }
    ]);
    expect(list).toHaveLength(2);
    expect(list[0]?.kind).toBe('daily-reach');
    expect(list[0]?.target).toBe(13);
    expect(list[0]?.records).toEqual({ '2026-12-02': 2000 });
    expect(list[1]?.target).toBe(1);
    expect(list[1]?.records).toEqual({});
    expect(normalizeStatistics(null)).toEqual([]);
  });
});
