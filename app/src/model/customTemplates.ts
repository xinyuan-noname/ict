import type { CustomPlan, CustomPlanMetric, CustomSeries, CustomSkill } from './customPlan';

interface TemplateItem {
  name: string;
  unit: string;
  target: number;
  icon?: string;
}

export interface ChecklistTemplate {
  key: string;
  metric: CustomPlanMetric;
  name: string;
  icon: string;
  unit: string;
  description: string;
  items: TemplateItem[];
}

function seriesFor(name: string, unit: string, target: number, icon: string): CustomSeries {
  return {
    id: `tpl_${Math.random().toString(36).slice(2, 8)}`,
    name,
    desc: `完成 {need} ${unit}`,
    icon,
    start: 1,
    end: Math.max(1, target),
    steps: 1,
    pointsStart: 0,
    pointsEnd: 0
  };
}

export const CHECKLIST_TEMPLATES: readonly ChecklistTemplate[] = [
  {
    key: 'exceed',
    metric: 'exceed',
    name: '超过型模板',
    icon: '📈',
    unit: '次',
    description: '设置一个目标值，完成越多越好。',
    items: [{ name: '每日目标', unit: '次', target: 10, icon: '📈' }]
  },
  {
    key: 'limit',
    metric: 'limit',
    name: '限额型模板',
    icon: '🧾',
    unit: '元',
    description: '设置一个上限，记录今天的使用量。',
    items: [{ name: '今日限额', unit: '元', target: 28, icon: '🧾' }]
  },
  {
    key: 'completion',
    metric: 'completion',
    name: '单一完成型模板',
    icon: '✅',
    unit: '项',
    description: '把事项逐条列出，完成打勾。',
    items: [
      { name: '事项一', unit: '项', target: 1, icon: '1️⃣' },
      { name: '事项二', unit: '项', target: 1, icon: '2️⃣' },
      { name: '事项三', unit: '项', target: 1, icon: '3️⃣' }
    ]
  },
  {
    key: 'multi',
    metric: 'multi',
    name: '多形式完成型模板',
    icon: '🔀',
    unit: '次',
    description: '同一目标拆成多种形式，分别完成。',
    items: [
      { name: '形式一', unit: '次', target: 1, icon: '1️⃣' },
      { name: '形式二', unit: '次', target: 1, icon: '2️⃣' },
      { name: '形式三', unit: '次', target: 1, icon: '3️⃣' }
    ]
  }
];

export function buildTemplatePlan(template: ChecklistTemplate): CustomPlan {
  const skills: CustomSkill[] = template.items.map((item) => ({
    name: item.name,
    icon: item.icon ?? template.icon,
    unit: item.unit,
    metric: template.metric,
    series: [seriesFor(item.name, item.unit, item.target, item.icon ?? template.icon)]
  }));
  return {
    title: template.name,
    icon: template.icon,
    description: template.description,
    metric: template.metric,
    mode: 'recurring',
    skills
  };
}
