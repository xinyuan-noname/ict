import { buildFallbackQuestions, buildFallbackReasoning } from '../src/features/custom/planGuidance';
import type { CustomPlan } from '../src/model/customPlan';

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
          desc: '阅读 {need} 页',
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

describe('AI 规划回退展示', () => {
  test('默认给出 4 个问答问题，并带上二级清单名称', () => {
    const questions = buildFallbackQuestions('数学真题');
    expect(questions.map((item) => item.id)).toEqual(['time', 'level', 'pace', 'intensity']);
    expect(questions[1]?.prompt).toContain('数学真题');
    expect(questions[0]?.options.length).toBeGreaterThanOrEqual(3);
  });

  test('旧服务端没有 reasoning 时生成可读的阶段思路', () => {
    const steps = buildFallbackReasoning(plan, '每天读一点书');
    expect(steps.map((item) => item.key)).toEqual(['goal', 'structure', 'metric', 'stage', 'check']);
    expect(steps.find((item) => item.key === 'structure')?.detail).toContain('阅读');
    expect(steps.find((item) => item.key === 'stage')?.detail).toContain('10→300');
  });

  test('有问答回答时补充校准步骤', () => {
    const steps = buildFallbackReasoning(plan, '每天读一点书', [
      { id: 'time', key: '30to60', label: '30–60 分钟' },
      { id: 'level', key: 'starter', label: '零基础 / 刚开始' },
      { id: 'pace', key: 'steady', label: '先易后难，稳步推进' }
    ]);
    const refine = steps.find((item) => item.key === 'refine');
    expect(refine?.detail).toContain('30–60 分钟');
    expect(refine?.detail).toContain('阅读');
  });
});
