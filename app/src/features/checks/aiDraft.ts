import type { PlanAnswer, PlanReasoningStep } from '../../api/customPlanApi';
import { createCheck, type Check } from '../../model/checkUnit';
import type { CustomPlan } from '../../model/customPlan';

function truncate(value: string, max: number): string {
  const text = value.trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/**
 * 把 AI 返回的 plan.skills 映射成 check 集里的 check 条目。
 * 服务端仍以 skills / series 作为 JSON 结构，但新信息架构里每条 skill 就是一条 check。
 */
export function planToChecks(plan: CustomPlan): Check[] {
  const seen = new Set<string>();
  const checks: Check[] = [];
  for (const skill of plan.skills) {
    const title = skill.name?.trim() ?? '';
    if (!title || seen.has(title)) {
      continue;
    }
    seen.add(title);
    checks.push(createCheck(title, skill.icon && skill.icon !== '🎯' ? skill.icon : '✅'));
  }
  return checks;
}

/** 预览页展示的规划步骤：用 check 集语言，不再出现一级 / 二级清单。 */
export function buildCheckReasoning(
  plan: CustomPlan,
  need: string,
  answers: readonly PlanAnswer[] = []
): PlanReasoningStep[] {
  const names = plan.skills.map((skill) => skill.name).filter(Boolean);
  const steps: PlanReasoningStep[] = [
    {
      key: 'goal',
      title: '理解目标',
      detail: `把「${truncate(need || plan.title, 46)}」理解为一件每天都能推进的小事，而不是一次性任务。`
    },
    {
      key: 'checks',
      title: '拆成 check',
      detail:
        names.length > 0
          ? `拆成 ${names.length} 条 check：${names.join(' / ')}；每条只记录「做了 / 没做」，不混用次数与金额。`
          : '先把目标拆成每天都能勾选的小动作，每条只记录「做了 / 没做」。'
    },
    {
      key: 'scope',
      title: '控制数量',
      detail: `保留 ${names.length || 3} 条左右，删掉重复和无法当天完成的大目标；check 太多会变成负担。`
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
      detail: `根据你的回答（${summary || '已按问答调整'}）调整 check 数量与难度，把太难的一条拆小，把太简单的合并。`
    });
  }

  steps.push({
    key: 'check',
    title: '可执行性检查',
    detail: '每条 check 都能在当天完成一次；饮水、运动、花销这类需要记录数值的目标，建议放到「统计」里。'
  });
  return steps;
}
