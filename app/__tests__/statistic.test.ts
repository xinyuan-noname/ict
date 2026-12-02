import {
  createDefaultStatistics,
  createStatistic,
  goalProgress,
  goalStatusText,
  goalsOf,
  normalizeStatistics,
  periodGoalLabel,
  periodLabel,
  statChartRangeLabel,
  statPeriodStart,
  statisticChartBuckets,
  statisticDisplayValue,
  statisticPeriodValue,
  withGoal,
  withStatisticValue,
  withoutGoal,
  type Statistic
} from '../src/model/statistic';

function water(records: Record<string, number> = {}): Statistic {
  return {
    ...createDefaultStatistics().find((statistic) => statistic.name === '饮水')!,
    records
  };
}

function weight(records: Record<string, number> = {}): Statistic {
  return {
    ...createDefaultStatistics().find((statistic) => statistic.name === '体重')!,
    records
  };
}

describe('默认统计', () => {
  test('默认是身高 / 体重 / 饮水 / 运动，可开关', () => {
    const defaults = createDefaultStatistics();
    expect(defaults.map((statistic) => statistic.name)).toEqual([
      '身高',
      '体重',
      '饮水',
      '运动'
    ]);
    expect(defaults.every((statistic) => statistic.enabled)).toBe(true);
    expect(defaults.every((statistic) => statistic.builtin)).toBe(true);
    expect(defaults.every((statistic) => statistic.goals.length === 0)).toBe(true);
  });

  test('身高体重取最新值，饮水运动按累计', () => {
    const defaults = createDefaultStatistics();
    expect(defaults.find((item) => item.name === '身高')?.aggregate).toBe('latest');
    expect(defaults.find((item) => item.name === '体重')?.aggregate).toBe('latest');
    expect(defaults.find((item) => item.name === '饮水')?.aggregate).toBe('sum');
    expect(defaults.find((item) => item.name === '运动')?.aggregate).toBe('sum');
  });
});

describe('周期汇总', () => {
  test('今日 / 本周 / 本季起点', () => {
    expect(statPeriodStart('day', '2026-12-02')).toBe('2026-12-02');
    expect(statPeriodStart('week', '2026-12-02')).toBe('2026-11-30');
    expect(statPeriodStart('quarter', '2026-12-02')).toBe('2026-10-01');
    expect(periodLabel('day')).toBe('今日');
    expect(periodLabel('week')).toBe('本周');
    expect(periodLabel('quarter')).toBe('本季');
  });

  test('累计型：周目标累加本周记录，日目标只看今天', () => {
    const statistic = water({
      '2026-11-30': 5000,
      '2026-12-01': 3000,
      '2026-12-02': 2000
    });
    expect(statisticPeriodValue(statistic, 'day', '2026-12-02')).toEqual({
      value: 2000,
      hasValue: true,
      day: '2026-12-02'
    });
    expect(statisticPeriodValue(statistic, 'week', '2026-12-02')).toEqual({
      value: 10000,
      hasValue: true,
      day: '2026-12-02'
    });
    expect(statisticPeriodValue(statistic, 'quarter', '2026-12-02').value).toBe(10000);
  });

  test('取最新值：周目标使用本周内最近一次记录', () => {
    const statistic = weight({
      '2026-11-20': 70,
      '2026-12-01': 69
    });
    expect(statisticPeriodValue(statistic, 'week', '2026-12-02').value).toBe(69);
    expect(statisticPeriodValue(statistic, 'day', '2026-12-02').hasValue).toBe(false);
  });

  test('卡片大数字：累计看今天，最新值看最近一次', () => {
    const statistic = water({ '2026-12-01': 3000, '2026-12-02': 1500 });
    expect(statisticDisplayValue(statistic, '2026-12-02').value).toBe(1500);
    expect(statisticDisplayValue(weight({ '2026-11-01': 70 }), '2026-12-02').value).toBe(70);
  });
});

describe('目标与达标', () => {
  test('达到型日 / 周 / 季目标', () => {
    const statistic = water({
      '2026-11-30': 5000,
      '2026-12-01': 3000,
      '2026-12-02': 2000
    });
    const dayGoal = withGoal(statistic, 'day', 2000);
    const weekGoal = withGoal(dayGoal, 'week', 12000);
    const quarterGoal = withGoal(weekGoal, 'quarter', 10000);

    const day = goalProgress(quarterGoal, goalsOf(quarterGoal)[0]!, '2026-12-02');
    expect(day.met).toBe(true);
    expect(day.ratio).toBe(1);
    expect(goalStatusText(quarterGoal, goalsOf(quarterGoal)[0]!, '2026-12-02')).toBe('已达标');

    const week = goalProgress(quarterGoal, goalsOf(quarterGoal)[1]!, '2026-12-02');
    expect(week.value).toBe(10000);
    expect(week.met).toBe(false);
    expect(week.gap).toBe(2000);
    expect(goalStatusText(quarterGoal, goalsOf(quarterGoal)[1]!, '2026-12-02')).toBe(
      '还差 2000 ml'
    );

    const quarter = goalProgress(quarterGoal, goalsOf(quarterGoal)[2]!, '2026-12-02');
    expect(quarter.met).toBe(true);
  });

  test('限额型：不超过上限才算达标', () => {
    const statistic = withGoal(weight({ '2026-12-01': 72 }), 'week', 70);
    const goal = goalsOf(statistic)[0]!;
    const progress = goalProgress(statistic, goal, '2026-12-02');
    expect(progress.met).toBe(false);
    expect(progress.gap).toBe(2);
    expect(goalStatusText(statistic, goal, '2026-12-02')).toBe('超出 2 kg');

    const under = withGoal(weight({ '2026-12-01': 68 }), 'week', 70);
    expect(goalProgress(under, goalsOf(under)[0]!, '2026-12-02').met).toBe(true);
    expect(goalStatusText(under, goalsOf(under)[0]!, '2026-12-02')).toContain('还剩 2 kg');
  });

  test('同一周期只保留一个目标，可以删除', () => {
    const first = withGoal(water(), 'day', 2000);
    const second = withGoal(first, 'day', 2500);
    expect(second.goals).toHaveLength(1);
    expect(second.goals[0]?.target).toBe(2500);
    expect(withoutGoal(second, second.goals[0]!.id).goals).toEqual([]);
    expect(periodGoalLabel('day')).toBe('每天');
    expect(periodGoalLabel('week')).toBe('每周');
    expect(periodGoalLabel('quarter')).toBe('每季');
  });

  test('没有记录时目标不算达标', () => {
    const statistic = withGoal(water(), 'day', 2000);
    const progress = goalProgress(statistic, statistic.goals[0]!, '2026-12-02');
    expect(progress.hasValue).toBe(false);
    expect(progress.met).toBe(false);
    expect(goalStatusText(statistic, statistic.goals[0]!, '2026-12-02')).toBe(
      '本周期还没记录'
    );
  });
});

describe('数值记录与清洗', () => {
  test('写入不修改原对象；写 0 等于删除当天记录', () => {
    const base = water({ '2026-12-01': 1000 });
    const next = withStatisticValue(base, '2026-12-01', 1500);
    expect(next.records['2026-12-01']).toBe(1500);
    expect(base.records['2026-12-01']).toBe(1000);

    const cleared = withStatisticValue(next, '2026-12-01', 0);
    expect(cleared.records['2026-12-01']).toBeUndefined();
  });

  test('清洗 v1 数据：target 转成每日目标，并补齐默认四项', () => {
    const normalized = normalizeStatistics([
      {
        id: 'stat_old_water',
        name: '饮水',
        icon: '💧',
        unit: 'ml',
        kind: 'daily-reach',
        target: 2000,
        records: { '2026-12-02': 1200, bad: 3 }
      },
      {
        name: '花销',
        icon: '💰',
        unit: '元',
        kind: 'daily-limit',
        target: 100,
        records: { '2026-12-02': 68 }
      }
    ]);
    const names = normalized.map((statistic) => statistic.name);
    expect(names).toEqual(['身高', '体重', '饮水', '运动', '花销']);
    const waterStat = normalized.find((statistic) => statistic.name === '饮水');
    expect(waterStat?.goals).toHaveLength(1);
    expect(waterStat?.goals[0]?.target).toBe(2000);
    expect(waterStat?.goals[0]?.period).toBe('day');
    expect(waterStat?.records).toEqual({ '2026-12-02': 1200 });
    expect(waterStat?.enabled).toBe(true);
    const spend = normalized.find((statistic) => statistic.name === '花销');
    expect(spend?.kind).toBe('limit');
    expect(spend?.builtin).toBeUndefined();
  });

  test('保留关闭状态，并去重同周期目标', () => {
    const normalized = normalizeStatistics([
      {
        name: '运动',
        unit: '分钟',
        kind: 'reach',
        enabled: false,
        goals: [
          { id: 'g1', period: 'day', target: 30 },
          { id: 'g2', period: 'day', target: 60 },
          { id: 'g3', period: 'week', target: 200 }
        ]
      }
    ]);
    const exercise = normalized.find((statistic) => statistic.name === '运动');
    expect(exercise?.enabled).toBe(false);
    expect(exercise?.goals).toHaveLength(2);
    expect(exercise?.goals[0]?.target).toBe(30);
  });
});

describe('统计图表聚合', () => {
  test('日 / 周 / 月 / 季的柱状数据与目标线', () => {
    const stat: Statistic = {
      ...water({
        '2026-11-26': 100,
        '2026-12-01': 500,
        '2026-12-02': 1500
      }),
      goals: [
        { id: 'g_day', period: 'day', target: 1000 },
        { id: 'g_week', period: 'week', target: 1500 }
      ]
    };
    const days = statisticChartBuckets(stat, 'day', '2026-12-02');
    expect(days).toHaveLength(7);
    expect(days[0]?.label).toBe('26');
    expect(days[0]?.value).toBe(100);
    expect(days[5]?.value).toBe(500);
    expect(days[6]?.value).toBe(1500);
    expect(days[6]?.met).toBe(true);

    const weeks = statisticChartBuckets(stat, 'week', '2026-12-02');
    expect(weeks).toHaveLength(6);
    expect(weeks[weeks.length - 1]?.label).toBe('11/30');
    expect(weeks[weeks.length - 1]?.value).toBe(2000);
    expect(weeks[weeks.length - 1]?.met).toBe(true);

    const months = statisticChartBuckets(stat, 'month', '2026-12-02');
    expect(months).toHaveLength(6);
    expect(months[months.length - 1]?.label).toBe('12月');
    expect(months[months.length - 1]?.value).toBe(2000);
    expect(months[months.length - 1]?.met).toBeUndefined();

    const quarters = statisticChartBuckets(stat, 'quarter', '2026-12-02');
    expect(quarters).toHaveLength(4);
    expect(quarters[quarters.length - 1]?.label).toBe('Q4');
    expect(quarters[quarters.length - 1]?.value).toBe(2100);
  });

  test('取最新值按桶内最后一次记录', () => {
    const stat: Statistic = weight({
      '2026-12-01': 70,
      '2026-12-02': 68
    });
    const days = statisticChartBuckets(stat, 'day', '2026-12-02');
    expect(days[5]?.value).toBe(70);
    expect(days[6]?.value).toBe(68);
    const months = statisticChartBuckets(stat, 'month', '2026-12-02');
    expect(months[months.length - 1]?.value).toBe(68);
  });

  test('周期文案', () => {
    expect(statChartRangeLabel('day')).toBe('最近 7 天');
    expect(statChartRangeLabel('week')).toBe('最近 6 周');
    expect(statChartRangeLabel('month')).toBe('最近 6 个月');
    expect(statChartRangeLabel('quarter')).toBe('最近 4 季');
  });
});

