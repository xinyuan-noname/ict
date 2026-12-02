import {
  migrateCheckUnitsToItems,
  migrateCustomPlansToItems
} from '../src/model/legacyItemsMigration';

const legacyUnits = {
  categories: [
    { id: 'cat_daily', name: '日常', icon: '🗂' },
    { id: 'cat_study', name: '学习', icon: '📚' }
  ],
  sets: [
    {
      id: 'set_morning',
      name: '早晨流程',
      icon: '🌅',
      categoryId: 'cat_daily',
      checks: [
        { id: 'c_wake', title: '7 点起床', icon: '☀️' },
        { id: 'c_stretch', title: '拉伸', icon: '🧘' }
      ]
    },
    {
      id: 'set_study',
      name: '每天英语',
      icon: '📚',
      categoryId: 'cat_study',
      checks: [{ id: 'c_words', title: '背单词' }]
    }
  ]
};

const logs = {
  c_wake: { '2026-11-30': 1, '2026-12-02': 1 },
  c_stretch: {},
  c_words: { '2026-12-01': 1 }
};

describe('旧 check 集迁移到条目', () => {
  test('旧 check 集 → 清单集，旧 check → 条目，保留类别与最近完成日', () => {
    const state = migrateCheckUnitsToItems(legacyUnits, logs);
    expect(state).not.toBeNull();
    expect(state?.categories.map((category) => category.name)).toEqual(['日常', '学习']);
    expect(state?.sets.map((set) => set.name)).toEqual(['早晨流程', '每天英语']);
    expect(state?.items.map((item) => item.title)).toEqual(['7 点起床', '拉伸', '背单词']);

    const wake = state?.items.find((item) => item.id === 'c_wake');
    expect(wake?.setId).toBe('set_morning');
    expect(wake?.categoryIds).toEqual(['cat_daily']);
    expect(wake?.doneDay).toBe('2026-12-02');

    const stretch = state?.items.find((item) => item.id === 'c_stretch');
    expect(stretch?.doneDay).toBeUndefined();

    const words = state?.items.find((item) => item.id === 'c_words');
    expect(words?.setId).toBe('set_study');
    expect(words?.categoryIds).toEqual(['cat_study']);
    expect(words?.doneDay).toBe('2026-12-01');
  });

  test('没有可迁移内容时返回 null', () => {
    expect(migrateCheckUnitsToItems(null, null)).toBeNull();
    expect(migrateCheckUnitsToItems({ categories: [], sets: [] }, null)).toBeNull();
  });
});

describe('旧 customPlans 迁移到条目', () => {
  test('旧清单 → 清单集，旧二级清单 → 条目', () => {
    const state = migrateCustomPlansToItems([
      {
        plan: {
          id: 'plan_a',
          title: '英语提升',
          icon: '📚',
          skills: [
            { name: '背单词', icon: '📖' },
            { name: '听力', icon: '🎧' },
            { name: '背单词', icon: '📖' }
          ]
        }
      }
    ]);
    expect(state).not.toBeNull();
    expect(state?.sets[0]?.name).toBe('英语提升');
    expect(state?.items.map((item) => item.title)).toEqual(['背单词', '听力']);
    expect(state?.items.every((item) => item.setId === state?.sets[0]?.id)).toBe(true);
    expect(state?.categories.length).toBeGreaterThan(0);
  });

  test('空数组或无效数据返回 null', () => {
    expect(migrateCustomPlansToItems([])).toBeNull();
    expect(migrateCustomPlansToItems(null)).toBeNull();
    expect(migrateCustomPlansToItems([{ foo: 'bar' }])).toBeNull();
  });
});
