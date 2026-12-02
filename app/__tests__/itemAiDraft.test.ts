import { buildItemReasoning, planToItemTitles } from '../src/features/items/aiDraft';
import type { CustomPlan } from '../src/model/customPlan';

function plan(overrides: Partial<CustomPlan> = {}): CustomPlan {
  return {
    title: '专业课复习',
    icon: '📚',
    description: '',
    skills: [
      {
        name: '第一章·笔记',
        icon: '📝',
        unit: '次',
        series: []
      },
      {
        name: '第一章·例题',
        icon: '🧮',
        unit: '次',
        series: []
      },
      {
        name: '  第一章·笔记  ',
        icon: '📝',
        unit: '次',
        series: []
      }
    ],
    ...overrides
  };
}

describe('AI 清单集草稿', () => {
  test('每条 skill 变成一条条目并去重', () => {
    expect(planToItemTitles(plan())).toEqual(['第一章·笔记', '第一章·例题']);
  });

  test('规划步骤用清单集 / 条目语言', () => {
    const steps = buildItemReasoning(plan(), '我要复习 12 章');
    expect(steps.map((step) => step.key)).toEqual(['goal', 'items', 'scope', 'check']);
    const text = steps.map((step) => `${step.title} ${step.detail}`).join('\n');
    expect(text).toContain('第一章·笔记');
    expect(text).toContain('统计');
    expect(text).not.toContain('二级');
    expect(text).not.toContain('一级');
  });

  test('回答问答后补充校准步骤', () => {
    const steps = buildItemReasoning(plan(), '我要复习 12 章', [
      { id: 'time', key: 'lt30', label: '30 分钟以内' }
    ]);
    expect(steps.map((step) => step.key)).toEqual([
      'goal',
      'items',
      'scope',
      'refine',
      'check'
    ]);
    expect(steps.find((step) => step.key === 'refine')?.detail).toContain('30 分钟以内');
  });

  test('空计划不生成条目', () => {
    expect(planToItemTitles(plan({ skills: [] }))).toEqual([]);
    expect(buildItemReasoning(plan({ skills: [] }), '')).toHaveLength(4);
  });
});
