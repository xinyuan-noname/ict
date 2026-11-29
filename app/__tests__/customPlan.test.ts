import {
  createCustomPlanState,
  customPeriodCount,
  customPlanTitle,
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

  test('按周期汇总记录：天 / 月', () => {
    const daily = {
      '2026-11-01': 1,
      '2026-11-15': 2,
      '2026-11-29': 3
    };
    expect(customPeriodCount(daily, 'day', '2026-11-29')).toBe(3);
    expect(customPeriodCount(daily, 'month', '2026-11-29')).toBe(6);
  });

  test('不再把“我的清单”当作一级标题', () => {
    expect(customPlanTitle({ ...plan, title: '我的清单' })).toBe('阅读清单');
    expect(createCustomPlanState({ ...plan, title: '我的清单' }).plan.title).toBe('阅读清单');
  });
});

