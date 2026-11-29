import type { Category, ListKey } from '../navigation/shellState';

export type ChecklistMetricType = 'exceed' | 'limit' | 'completion' | 'record';

export const CHECKLIST_METRICS: Readonly<
  Record<ChecklistMetricType, { label: string; hint: string; color: string }>
> = {
  exceed: {
    label: '超过型',
    hint: '目标越高越好',
    color: '#1F9D63'
  },
  limit: {
    label: '限额型',
    hint: '额度内使用，超出提示',
    color: '#B7791F'
  },
  completion: {
    label: '完成型',
    hint: '逐项完成即达成',
    color: '#3B6FD4'
  },
  record: {
    label: '多形式记录型',
    hint: '多种运动，按周 / 月 / 季汇总',
    color: '#0F8B8D'
  }
};

export interface ChecklistDef {
  key: ListKey;
  category: Category;
  name: string;
  unit: string;
  metric: ChecklistMetricType;
  supportsMetricSwitch: boolean;
  /** 清单图标（emoji，避免引入图标字体依赖） */
  icon: string;
  /** 列表卡片上的一句话说明 */
  tagline: string;
  /** 详情页的空态/说明文案 */
  description: string;
}

// 只承载元数据与装配映射，不含业务规则；缺键时由数据页渲染「暂不可用」。
// 新增清单：在这里登记元数据，再在 features/registry.tsx 绑定面板。
export const CHECKLISTS: Readonly<Record<ListKey, ChecklistDef>> = Object.freeze({
  water: {
    key: 'water',
    category: 'health',
    name: '喝水',
    unit: 'ml',
    metric: 'exceed',
    supportsMetricSwitch: false,
    icon: '💧',
    tagline: '每一杯都算数',
    description: '按身体档案计算每日目标，记录每一杯水。'
  },
  medication: {
    key: 'medication',
    category: 'health',
    name: '服药',
    unit: '次',
    metric: 'completion',
    supportsMetricSwitch: false,
    icon: '💊',
    tagline: '按时，不漏一次',
    description: '按早/中/晚/睡前四个时段管理药物与打卡。'
  },
  sport: {
    key: 'sport',
    category: 'health',
    name: '运动',
    unit: '步',
    metric: 'record',
    supportsMetricSwitch: true,
    icon: '🏃',
    tagline: '今天也动起来',
    description: '记录步行、骑行与跑步，累计运动成就。'
  },
  expense: {
    key: 'expense',
    category: 'health',
    name: '花销',
    unit: '元',
    metric: 'limit',
    supportsMetricSwitch: false,
    icon: '💰',
    tagline: '今天花了多少',
    description: '记录每天的花销，默认预算 28 元。'
  },
  english: {
    key: 'english',
    category: 'learning',
    name: '英语',
    unit: '词',
    metric: 'exceed',
    supportsMetricSwitch: false,
    icon: '📖',
    tagline: '每天二十个词',
    description: '用小步快跑的方式积累词汇与连续天数。'
  },
  custom: {
    key: 'custom',
    category: 'custom',
    name: '自定义',
    unit: '次',
    metric: 'completion',
    supportsMetricSwitch: false,
    icon: '✨',
    tagline: '告诉 AI 你想坚持什么',
    description: '根据你的需求生成一级清单、二级技能和成就。'
  }
});

export function checklistOf(key: ListKey): ChecklistDef {
  return CHECKLISTS[key];
}

export function checklistsOf(category: Category): readonly ChecklistDef[] {
  const order: readonly ListKey[] = category === 'health'
    ? ['water', 'medication', 'sport', 'expense']
    : category === 'learning'
      ? ['english']
      : ['custom'];
  return order.map((key) => CHECKLISTS[key]);
}