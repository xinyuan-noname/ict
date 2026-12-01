import { buildCheckReasoning, planToChecks } from '../src/features/checks/aiDraft';
import type { CustomPlan } from '../src/model/customPlan';

function plan(overrides: Partial<CustomPlan> = {}): CustomPlan {
  return {
    title: '每天英语',
    icon: '📚',
    description: '',
    skills: [
      {
        name: '背单词',
        icon: '📖',
        unit: '个',
        series: [
          {
            id: 'words',
            name: '背单词',
            desc: '背 {need} 个单词',
            icon: '📖',
            start: 10,
            end: 100,
            steps: 5,
            pointsStart: 10,
            pointsEnd: 50
          }
        ]
      },
      {
        name: '听听力',
        icon: '🎯',
        unit: '分钟',
        series: []
      },
      {
        name: '  背单词  ',
        icon: '📖',
        unit: '个',
        series: []
      }
    ],
    ...overrides
  };
}

describe('AI 草稿映射', () => {
  test('每条 skill 变成一条 check，并去重、裁剪', () => {
    const checks = planToChecks(plan());
    expect(checks.map((check) => check.title)).toEqual(['背单词', '听听力']);
    expect(checks[0]?.icon).toBe('📖');
    expect(checks[1]?.icon).toBe('✅');
    expect(checks.every((check) => check.id.startsWith('chk_'))).toBe(true);
  });

  test('规划步骤用 check 语言，不再出现一级 / 二级清单', () => {
    const steps = buildCheckReasoning(plan(), '我想每天学英语');
    expect(steps.map((step) => step.key)).toEqual(['goal', 'checks', 'scope', 'check']);
    const text = steps.map((step) => `${step.title} ${step.detail}`).join('\n');
    expect(text).toContain('背单词');
    expect(text).toContain('听听力');
    expect(text).not.toContain('二级');
    expect(text).not.toContain('一级');
    expect(text).toContain('统计');
  });

  test('回答问答后补充校准步骤，且仍在可执行性检查之前', () => {
    const steps = buildCheckReasoning(plan(), '我想每天学英语', [
      { id: 'time', key: 'lt30', label: '30 分钟以内' },
      { id: 'level', key: 'starter', label: '零基础 / 刚开始' }
    ]);
    expect(steps.map((step) => step.key)).toEqual(['goal', 'checks', 'scope', 'refine', 'check']);
    expect(steps.find((step) => step.key === 'refine')?.detail).toContain('30 分钟以内');
  });

  test('空计划也能给出可读步骤，但不会生成 check', () => {
    const empty = plan({ skills: [] });
    expect(planToChecks(empty)).toEqual([]);
    expect(buildCheckReasoning(empty, '')).toHaveLength(4);
  });
});
