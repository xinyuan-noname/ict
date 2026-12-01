import { migrateCustomPlansToUnits } from '../src/model/legacyCheckMigration';
import { DEFAULT_CATEGORY_ID } from '../src/model/checkUnit';
import type { CustomPlan, CustomPlanState } from '../src/model/customPlan';

function state(overrides: Partial<CustomPlan> = {}, skillNames: string[] = ['背单词', '听力']): CustomPlanState {
  return {
    plan: {
      id: 'plan_a',
      title: '英语提升',
      icon: '📚',
      description: '',
      skills: skillNames.map((name, index) => ({
        name,
        icon: index === 0 ? '📖' : '🎧',
        unit: '次',
        series: []
      })),
      ...overrides
    },
    itemProgress: {},
    itemTargets: {},
    dailyBySkill: {},
    targetsBySkill: {},
    periodsBySkill: {}
  };
}

describe('旧清单一键迁移', () => {
  test('每份旧清单变成一个 check 集，旧二级变成 check', () => {
    const units = migrateCustomPlansToUnits([
      state(),
      state({ id: 'plan_b', title: '备考', icon: '🎯' }, ['刷题'])
    ]);
    expect(units).not.toBeNull();
    expect(units?.categories).toHaveLength(1);
    expect(units?.categories[0]?.id).toBe(DEFAULT_CATEGORY_ID);
    expect(units?.sets).toHaveLength(2);
    expect(units?.sets[0]?.name).toBe('英语提升');
    expect(units?.sets[0]?.icon).toBe('📚');
    expect(units?.sets[0]?.checks.map((check) => check.title)).toEqual(['背单词', '听力']);
    expect(units?.sets[0]?.checks[0]?.icon).toBe('📖');
    expect(units?.sets[0]?.categoryId).toBe(DEFAULT_CATEGORY_ID);
    expect(units?.sets[0]?.enabled).toBe(true);
    expect(units?.sets[1]?.checks.map((check) => check.title)).toEqual(['刷题']);
  });

  test('重复的二级名称只保留第一条', () => {
    const units = migrateCustomPlansToUnits([state({}, ['背单词', '背单词', '听力'])]);
    expect(units?.sets[0]?.checks.map((check) => check.title)).toEqual(['背单词', '听力']);
  });

  test('没有任何可迁移条目时返回 null，不写空数据', () => {
    expect(migrateCustomPlansToUnits([])).toBeNull();
    expect(migrateCustomPlansToUnits([state({}, [])])).toBeNull();
    expect(migrateCustomPlansToUnits([state({ title: '   ' }, [''])])).toBeNull();
  });

  test('旧清单标题会兜底生成可读名称', () => {
    const units = migrateCustomPlansToUnits([state({ title: '我的清单' }, ['阅读'])]);
    expect(units?.sets[0]?.name).toBeTruthy();
    expect(units?.sets[0]?.name).not.toBe('我的清单');
  });
});
