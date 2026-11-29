import {
  buildStageMilestones,
  CUSTOM_PLAN_METRICS,
  createCustomPlanState,
  customPeriodCount,
  customPeriodTrend,
  customPlanTitle,
  customPlanMetricLabel,
  customSkillQuota,
  customSkillItems,
  customSeriesNeeds,
  type CustomPlan
} from '../src/model/customPlan';

const plan: CustomPlan = {
  title: '备考',
  icon: '📚',
  description: '每天推进一点',
  skills: [
    {
      name: '阅读',
      icon: '📖',
      unit: '页',
      series: [
        {
          id: 'reading_main',
          name: '阅读',
          desc: '阅读累计达到 {need} 页',
          icon: '📖',
          start: 10,
          end: 300,
          steps: 5,
          pointsStart: 20,
          pointsEnd: 60
        }
      ]
    }
  ]
};

describe('自定义清单', () => {
  test('由序列生成对数阈值和条目', () => {
    expect(customSeriesNeeds(plan.skills[0].series[0])).toEqual([10, 23, 55, 130, 300]);
    const state = createCustomPlanState(plan);
    const items = customSkillItems(state, '阅读');
    expect(items).toHaveLength(5);
    expect(items[0].need).toBe(10);
    expect(items[4].need).toBe(300);
    expect(items[0].progress).toBe(0);
  });

  test('清单支持可选截止日期与按天/周/月周期', () => {
    const state = createCustomPlanState({ ...plan, period: 'week', deadline: '2026-12-31' });
    expect(state.plan.period).toBe('week');
    expect(state.plan.deadline).toBe('2026-12-31');
    expect(state.periodsBySkill['阅读']).toBe('week');
  });

  test('二级清单可以覆盖一级周期', () => {
    const state = createCustomPlanState({
      ...plan,
      period: 'day',
      skills: [{ ...plan.skills[0], period: 'month' }]
    });
    expect(state.periodsBySkill['阅读']).toBe('month');
  });

  test('按周期汇总记录：天 / 月 / 季', () => {
    const daily = {
      '2026-10-01': 1,
      '2026-11-01': 1,
      '2026-11-15': 2,
      '2026-11-29': 3
    };
    expect(customPeriodCount(daily, 'day', '2026-11-29')).toBe(3);
    expect(customPeriodCount(daily, 'month', '2026-11-29')).toBe(6);
    expect(customPeriodCount(daily, 'quarter', '2026-11-29')).toBe(7);
  });

  test('超过型份额支持按天折算到周/月/季', () => {
    const skill = {
      name: '运动',
      icon: '🏃',
      unit: '次',
      metric: 'exceed' as const,
      quotas: { day: 2, week: 15 },
      series: plan.skills[0].series
    };
    expect(customSkillQuota(skill, 'day')).toBe(2);
    expect(customSkillQuota(skill, 'week')).toBe(15);
    expect(customSkillQuota(skill, 'month')).toBe(60);
    expect(customSkillQuota(skill, 'quarter')).toBe(180);
  });

  test('洞察趋势：周 7 天 / 月分桶 / 季 3 月', () => {
    const daily = {
      '2026-11-23': 1,
      '2026-11-24': 2,
      '2026-11-25': 3,
      '2026-11-26': 4,
      '2026-11-27': 5,
      '2026-11-28': 6,
      '2026-11-29': 7,
      '2026-11-01': 10,
      '2026-10-01': 20
    };
    const week = customPeriodTrend(daily, 'week', '2026-11-29');
    expect(week.labels).toHaveLength(7);
    expect(week.values).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const month = customPeriodTrend(daily, 'month', '2026-11-29');
    expect(month.labels.length).toBeGreaterThan(0);
    const quarter = customPeriodTrend(daily, 'quarter', '2026-11-29');
    expect(quarter.labels).toEqual(['10月', '11月', '12月']);
    expect(quarter.values[0]).toBe(20);
    expect(quarter.values[1]).toBe(38);
  });

  test('不再把“我的清单”当作一级标题', () => {
    expect(customPlanTitle({ ...plan, title: '我的清单' })).toBe('阅读清单');
    expect(createCustomPlanState({ ...plan, title: '我的清单' }).plan.title).toBe('阅读清单');
  });

  test('单一完成型与多形式完成型合并为完成型', () => {
    expect(customPlanMetricLabel('completion')).toBe('完成型');
    expect(customPlanMetricLabel('multi')).toBe('完成型');
    expect(customPlanMetricLabel('exceed')).toBe('完成型');
  });

  test('只剩完成型和限额型两种类型', () => {
    expect(CUSTOM_PLAN_METRICS.map((item) => item.key)).toEqual(['completion', 'limit']);
  });

  test('创建清单时初始化可撤回的记录历史', () => {
    const state = createCustomPlanState(plan);
    expect(state.recordsBySkill?.['阅读']).toEqual([]);
  });

  test('有截止日期时生成 7/14/30/45 天和月度阶段性成就', () => {
    const state = createCustomPlanState({
      ...plan,
      deadline: '2026-12-31',
      skills: [{ ...plan.skills[0], metric: 'exceed', quotas: { day: 2 } }]
    });
    const daily: Record<string, number> = {};
    for (let day = 23; day <= 29; day += 1) {
      daily[`2026-11-${day}`] = 3;
    }
    state.dailyBySkill['阅读'] = daily;
    const milestones = buildStageMilestones(state, state.plan.skills[0], '2026-11-29');
    expect(milestones.map((item) => item.key)).toEqual(
      expect.arrayContaining(['days_7', 'days_14', 'days_30'])
    );
    expect(milestones.find((item) => item.key === 'days_7')?.done).toBe(true);
    expect(milestones.find((item) => item.key === 'days_14')?.done).toBe(false);
    expect(milestones.some((item) => item.title.includes('冬月'))).toBe(true);
    expect(milestones.some((item) => item.title.includes('腊月'))).toBe(true);
  });
});

