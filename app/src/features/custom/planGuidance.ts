import type { PlanAnswer, PlanQuestion, PlanReasoningStep } from '../../api/customPlanApi';
import type { CustomPlan, CustomPlanMetric, CustomSkill } from '../../model/customPlan';

function truncate(value: string, max: number): string {
  const text = value.trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export function buildFallbackQuestions(skillName?: string): PlanQuestion[] {
  const name = skillName?.trim();
  return [
    {
      id: 'time',
      prompt: '每天大概能投入多少时间？',
      options: [
        { key: 'lt30', label: '30 分钟以内' },
        { key: '30to60', label: '30–60 分钟' },
        { key: '1to2h', label: '1–2 小时' },
        { key: 'gt2h', label: '2 小时以上' }
      ]
    },
    {
      id: 'level',
      prompt: name ? `目前你对「${name}」的基础如何？` : '目前的基础如何？',
      options: [
        { key: 'starter', label: '零基础 / 刚开始' },
        { key: 'some', label: '有一些基础' },
        { key: 'solid', label: '比较熟练' }
      ]
    },
    {
      id: 'pace',
      prompt: '你更喜欢哪种推进节奏？',
      options: [
        { key: 'steady', label: '先易后难，稳步推进' },
        { key: 'sprint', label: '集中突破，强度高一点' },
        { key: 'flexible', label: '灵活安排，不设固定节奏' }
      ]
    },
    {
      id: 'intensity',
      prompt: '看完草稿，你觉得这个强度如何？',
      options: [
        { key: 'low', label: '偏低，再提高一点' },
        { key: 'fit', label: '合适，按这个来' },
        { key: 'high', label: '偏高，先降一点' }
      ]
    }
  ];
}

// 旧服务端没有 reasoning 时，用当前草稿现场生成一份可读的规划思路。
export function buildFallbackReasoning(
  plan: CustomPlan,
  need: string,
  answers: PlanAnswer[] = []
): PlanReasoningStep[] {
  const names = plan.skills.map((skill) => skill.name);
  const measures = plan.skills.map((skill) => `${skill.name}按「${skill.unit}」`);
  const stages = plan.skills.flatMap((skill) => {
    const series = skill.series[0];
    return series
      ? [`${skill.name} ${series.start}→${series.end} ${skill.unit}（${series.steps} 档）`]
      : [];
  });
  const steps: PlanReasoningStep[] = [
    {
      key: 'goal',
      title: '理解目标',
      detail: `把「${truncate(need || plan.title, 46)}」理解为一份可以每天推进的清单，而不是一次性任务。`
    },
    {
      key: 'structure',
      title: '拆分清单',
      detail: `拆成 ${plan.skills.length} 个二级清单：${names.join(' / ') || plan.title}；每个清单只记录一种动作，避免重复打卡。`
    },
    {
      key: 'metric',
      title: '量化指标',
      detail: `为每个清单选择累计单位：${measures.join('，') || '一个可累计单位'}；这样每次记录都能累加。`
    },
    {
      key: 'stage',
      title: '设计阶段',
      detail: `${stages.join('；') || '按阶段设置目标'}。从低档起步，先易后难，避免第一天就设定过高目标。`
    }
  ];

  if (answers.length > 0) {
    const summary = answers
      .map((answer) => answer.label)
      .filter(Boolean)
      .join(' · ');
    const first = plan.skills[0];
    const series = first?.series[0];
    steps.push({
      key: 'refine',
      title: '问答校准',
      detail: series
        ? `根据你的回答（${summary || '已按问答调整'}），把「${first.name}」的阶段目标设为 ${series.start}→${series.end} ${first.unit}、${series.steps} 档，并同步校准其他清单。`
        : `根据你的回答（${summary || '已按问答调整'}）重新校准阶段目标。`
    });
  }

  steps.push({
    key: 'check',
    title: '可执行性检查',
    detail: '每个阶段都能在当天完成一次记录；没有把“学习”“努力”这类无法量化的词直接当成条目。'
  });
  return steps;
}

function withNeed(desc: string, unit: string): string {
  if (desc.includes('{need}')) {
    return desc;
  }
  return desc ? `${desc} 达到 {need} ${unit}` : `完成 {need} ${unit}`;
}

// 用户在预览里改类型时，把 series 结构一起改成对应语义，避免只改标签。
export function reshapeSkillForMetric(skill: CustomSkill, metric: CustomPlanMetric): CustomSkill {
  const baseSeries = skill.series;
  if (baseSeries.length === 0) {
    return { ...skill, metric };
  }
  if (metric === 'completion') {
    if (baseSeries.length > 1) {
      return {
        ...skill,
        metric,
        series: baseSeries.map((series) => ({
          ...series,
          start: 1,
          end: 1,
          steps: 1,
          desc: withNeed(`完成 {need} 次：${series.name}`, skill.unit)
        }))
      };
    }
    const base = baseSeries[0];
    if (!base) {
      return { ...skill, metric };
    }
    const actions = base.actions?.length ? base.actions : [base.name, `复盘${base.name}`];
    return {
      ...skill,
      metric,
      series: actions.slice(0, 3).map((action, index) => ({
        ...base,
        id: `${base.id}_item${index + 1}`,
        name: action,
        desc: withNeed(`完成 {need} 次：${action}`, skill.unit),
        start: 1,
        end: 1,
        steps: 1,
        object: action,
        method: base.method ?? '按步骤完成一次并记录',
        actions: [action, '记录完成情况'],
        verify: base.verify ?? '完成后勾选'
      }))
    };
  }
  if (metric === 'limit') {
    const base = baseSeries[0];
    if (!base) {
      return { ...skill, metric };
    }
    return {
      ...skill,
      metric,
      series: [
        {
          ...base,
          start: 1,
          end: 28,
          steps: 1,
          desc: withNeed(`控制在 {need} ${skill.unit}以内`, skill.unit),
          object: `今天的${skill.name}额度`,
          method: '每次使用后记录，累计接近上限就停止',
          actions: ['记录本次使用', '累计对比上限', '接近上限时停止'],
          verify: `当天累计不超过 28 ${skill.unit}`
        }
      ]
    };
  }
  if (metric === 'multi') {
    const normalized = baseSeries.map((series) => ({
      ...series,
      start: Math.max(1, series.start),
      end: series.end > Math.max(1, series.start) ? series.end : Math.max(10, series.start * 2),
      steps: series.steps >= 3 ? series.steps : 5,
      desc: withNeed(series.desc, skill.unit)
    }));
    if (normalized.length === 1) {
      const base = normalized[0];
      if (!base) {
        return { ...skill, metric, series: normalized };
      }
      normalized.push({
        ...base,
        id: `${base.id}_form2`,
        name: '形式 B',
        desc: withNeed(`完成 {need} ${skill.unit}（形式 B）`, skill.unit),
        object: `${skill.name}的另一种完成形式`,
        method: '换一种形式完成同样的目标',
        actions: ['完成形式 A', '完成形式 B', '记录两种形式'],
        verify: '两种形式各完成 1 次并记录'
      });
    }
    return { ...skill, metric, series: normalized };
  }
  return {
    ...skill,
    metric,
    series: baseSeries.map((series) => ({
      ...series,
      start: Math.max(1, series.start),
      end: series.end > Math.max(1, series.start) ? series.end : Math.max(10, series.start * 2),
      steps: series.steps >= 3 ? series.steps : 5,
      desc: withNeed(series.desc, skill.unit)
    }))
  };
}
