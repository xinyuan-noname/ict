import { buildFallbackQuestions, buildFallbackReasoning, reshapeSkillForMetric } from '../src/features/custom/planGuidance';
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

describe('类型切换时的结构重塑', () => {
  const skill = {
    name: '数学',
    icon: '📐',
    unit: '题',
    series: [
      {
        id: 'math_main',
        name: '数学',
        desc: '完成 {need} 道题',
        icon: '📐',
        start: 1,
        end: 540,
        steps: 5,
        pointsStart: 10,
        pointsEnd: 40,
        object: '高数基础题',
        method: '先看例题再做',
        actions: ['复习 1 个知识点', '做 6 道题', '订正 2 道错题'],
        verify: '做对 5/6 道'
      }
    ]
  };

  test('改成单一完成型后拆成一次性事项', () => {
    const next = reshapeSkillForMetric(skill, 'completion');
    expect(next.series.length).toBeGreaterThanOrEqual(2);
    for (const item of next.series) {
      expect(item.start).toBe(1);
      expect(item.end).toBe(1);
      expect(item.steps).toBe(1);
      expect(item.desc).toContain('{need}');
      expect(item.actions?.length).toBeGreaterThanOrEqual(2);
    }
  });

  test('改成限额型后只有一条额度', () => {
    const next = reshapeSkillForMetric(skill, 'limit');
    expect(next.series).toHaveLength(1);
    expect(next.series[0]?.end).toBe(28);
    expect(next.series[0]?.steps).toBe(1);
    expect(next.series[0]?.desc).toContain('{need}');
  });

  test('改成多形式后至少两种形式', () => {
    const next = reshapeSkillForMetric(skill, 'multi');
    expect(next.series.length).toBeGreaterThanOrEqual(2);
  });

  test('从完成型改回超过型会恢复阶段结构', () => {
    const completed = reshapeSkillForMetric(skill, 'completion');
    const exceeded = reshapeSkillForMetric(completed, 'exceed');
    for (const item of exceeded.series) {
      expect(item.start).toBeGreaterThanOrEqual(1);
      expect(item.end).toBeGreaterThan(item.start);
      expect(item.steps).toBeGreaterThanOrEqual(3);
    }
  });
});
