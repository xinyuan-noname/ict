import type { PlanAnswer, PlanReasoningStep } from '../../api/customPlanApi';
import type { CustomPlan } from '../../model/customPlan';

function truncate(value: string, max: number): string {
  const text = value.trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/**
 * AI 返回的 plan.skills 映射为清单集里的一次性条目。
 * 服务端仍以 skills 作为 JSON 结构，新架构里每条 skill 就是一条条目。
 */
export function planToItemTitles(plan: CustomPlan): string[] {
  const seen = new Set<string>();
  const titles: string[] = [];
  for (const skill of plan.skills) {
    const title = skill.name?.trim() ?? '';
    if (!title || seen.has(title)) {
      continue;
    }
    seen.add(title);
    titles.push(title);
  }
  return titles;
}

/** 预览页的规划步骤：清单集 / 条目语言，不出现一级/二级清单。 */
export function buildItemReasoning(
  plan: CustomPlan,
  need: string,
  answers: readonly PlanAnswer[] = []
): PlanReasoningStep[] {
  const titles = planToItemTitles(plan);
  const steps: PlanReasoningStep[] = [
    {
      key: 'goal',
      title: '理解目标',
      detail: `把「${truncate(need || plan.title, 46)}」理解成一个可以逐条完成的项目，而不是一次性任务。`
    },
    {
      key: 'items',
      title: '拆成条目',
      detail:
        titles.length > 0
          ? `拆成 ${titles.length} 条一次性条目：${titles.join(' / ')}；每条完成后即结束，不重复打卡。`
          : '先把目标拆成可以一次完成的小条目，再归入清单集。'
    },
    {
      key: 'scope',
      title: '控制数量',
      detail: `保留 ${titles.length || 3} 条左右，删掉重复和无法一次完成的大目标；条目太多会降低完成率。`
    }
  ];

  if (answers.length > 0) {
    const summary = answers
      .map((answer) => answer.label)
      .filter(Boolean)
      .join(' · ');
    steps.push({
      key: 'refine',
      title: '问答校准',
      detail: `根据你的回答（${summary || '已按问答调整'}）调整条目数量与粒度，把太大的条目拆小。`
    });
  }

  steps.push({
    key: 'check',
    title: '可执行性检查',
    detail: '每条都能一次完成；饮水、运动这类需要记录数值的目标，放到「统计」里设日 / 周 / 季目标。'
  });
  return steps;
}
