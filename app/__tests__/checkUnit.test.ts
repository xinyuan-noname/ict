import {
  activeStreak,
  completedChecksOn,
  createCheck,
  createCheckSet,
  createDefaultUnits,
  enabledSets,
  monthDoneByDay,
  monthDoneTotal,
  normalizeCheckUnits,
  removeSetLogs,
  setDayTotals,
  setsDayTotals,
  toggleCheckDone,
  visibleGroups,
  withCheckDone,
  DEFAULT_CATEGORY_ID,
  type CheckUnits
} from '../src/model/checkUnit';

function sampleUnits(): CheckUnits {
  return {
    categories: [
      { id: 'cat_a', name: '生活', icon: '🗂' },
      { id: 'cat_b', name: '学习', icon: '📚' }
    ],
    sets: [
      {
        id: 's1',
        name: '早晨',
        icon: '🌅',
        categoryId: 'cat_a',
        checks: [
          { id: 'c1', title: '早起' },
          { id: 'c2', title: '拉伸' }
        ]
      },
      {
        id: 's2',
        name: '英语',
        icon: '📚',
        categoryId: 'cat_b',
        checks: [{ id: 'c3', title: '背单词' }]
      },
      {
        id: 's3',
        name: '已关闭',
        icon: '📋',
        categoryId: 'cat_b',
        enabled: false,
        checks: [{ id: 'c4', title: '不该出现' }]
      }
    ]
  };
}

describe('check 最小单位', () => {
  test('默认只有一个「日常」分类，没有预置 check', () => {
    const units = createDefaultUnits();
    expect(units.categories).toHaveLength(1);
    expect(units.categories[0]?.id).toBe(DEFAULT_CATEGORY_ID);
    expect(units.sets).toEqual([]);
  });

  test('新建 check 会裁掉首尾空格并限制标题长度', () => {
    const check = createCheck('  读书  ', '📖');
    expect(check.title).toBe('读书');
    expect(check.icon).toBe('📖');
    expect(check.id).toMatch(/^chk_/);

    const long = createCheck('一'.repeat(80));
    expect(long.title.length).toBe(30);
    expect(createCheck('   ').title).toBe('未命名 check');
  });

  test('新建 check 集默认开启，分类与条目会被复制', () => {
    const source = [createCheck('喝水')];
    const set = createCheckSet({
      name: ' 早晨 ',
      icon: '🌅',
      categoryId: 'cat_a',
      checks: source
    });
    expect(set.name).toBe('早晨');
    expect(set.categoryId).toBe('cat_a');
    expect(set.enabled).toBe(true);
    expect(set.checks).toHaveLength(1);
    expect(set.checks).not.toBe(source);
    expect(set.id).toMatch(/^set_/);
  });
});

describe('打卡记录', () => {
  test('勾选与取消不修改原对象，清空后不留空日期', () => {
    const base = {};
    const done = toggleCheckDone(base, 'c1', '2026-12-02');
    expect(done).toEqual({ c1: { '2026-12-02': 1 } });
    expect(base).toEqual({});

    const undone = toggleCheckDone(done, 'c1', '2026-12-02');
    expect(undone).toEqual({});
    expect(done).toEqual({ c1: { '2026-12-02': 1 } });
  });

  test('重复写入同一状态时返回原引用', () => {
    const done = withCheckDone({}, 'c1', '2026-12-02', true);
    expect(withCheckDone(done, 'c1', '2026-12-02', true)).toBe(done);
    expect(withCheckDone({}, 'c1', '2026-12-02', false)).toEqual({});
  });

  test('按天统计只计算已开启 check 集', () => {
    const units = sampleUnits();
    const logs = {
      c1: { '2026-12-02': 1 },
      c3: { '2026-12-02': 1 },
      c4: { '2026-12-02': 1 }
    };
    expect(setsDayTotals(enabledSets(units), logs, '2026-12-02')).toEqual({ done: 2, total: 3 });
    expect(setDayTotals(units.sets[0]!, logs, '2026-12-02')).toEqual({ done: 1, total: 2 });
    expect(completedChecksOn(units, logs, '2026-12-02').map((item) => item.check.id)).toEqual([
      'c1',
      'c3'
    ]);
  });

  test('分类分组按分类顺序，空分类与关闭的 check 集不会出现', () => {
    const units = sampleUnits();
    units.categories.push({ id: 'cat_empty', name: '空分类', icon: '🎨' });
    const groups = visibleGroups(units);
    expect(groups.map((group) => group.category.id)).toEqual(['cat_a', 'cat_b']);
    expect(groups[1]?.sets.map((set) => set.id)).toEqual(['s2']);
  });

  test('月汇总按天累加，停用的 check 集不计入', () => {
    const units = sampleUnits();
    const logs = {
      c1: { '2026-11-30': 1, '2026-12-01': 1, '2026-12-02': 1 },
      c3: { '2026-12-01': 1 },
      c4: { '2026-12-01': 1 }
    };
    expect(monthDoneByDay(units, logs, '2026-12')).toEqual({
      '2026-12-01': 2,
      '2026-12-02': 1
    });
    expect(monthDoneTotal(units, logs, '2026-12')).toBe(3);
  });

  test('连续打卡从今天往前数，断一天就停', () => {
    const units = sampleUnits();
    const logs = {
      c1: {
        '2026-12-02': 1,
        '2026-12-01': 1,
        '2026-11-30': 1,
        '2026-11-28': 1
      }
    };
    expect(activeStreak(units, logs, '2026-12-02')).toBe(3);
    expect(activeStreak(units, {}, '2026-12-02')).toBe(0);
  });

  test('删除 check 集时会清掉它自己的记录', () => {
    const units = sampleUnits();
    const logs = {
      c1: { '2026-12-02': 1 },
      c3: { '2026-12-02': 1 }
    };
    const trimmed = removeSetLogs(units.sets[0]!, logs);
    expect(trimmed.c1).toBeUndefined();
    expect(trimmed.c3).toEqual({ '2026-12-02': 1 });
  });
});

describe('本地数据结构清洗', () => {
  test('坏数据回落到默认分类', () => {
    expect(normalizeCheckUnits(null).categories[0]?.id).toBe(DEFAULT_CATEGORY_ID);
    expect(normalizeCheckUnits({}).sets).toEqual([]);
    expect(normalizeCheckUnits({ categories: 'x', sets: 'y' }).categories).toHaveLength(1);
  });

  test('没有分类但有 check 集时补一个默认分类', () => {
    const units = normalizeCheckUnits({
      sets: [{ name: '早晨', checks: [{ title: '早起' }] }]
    });
    expect(units.categories).toHaveLength(1);
    expect(units.sets[0]?.categoryId).toBe(units.categories[0]?.id);
    expect(units.sets[0]?.checks[0]?.title).toBe('早起');
  });

  test('未知分类回落到第一个分类，重复 id 会被重新分配', () => {
    const units = normalizeCheckUnits({
      categories: [{ id: 'cat_x', name: '工作', icon: '💼' }],
      sets: [
        {
          id: 'set_dup',
          name: '工作 check',
          categoryId: 'missing',
          checks: [
            { id: 'chk_dup', title: '一' },
            { id: 'chk_dup', title: '二' },
            { id: 'chk_dup', title: '二' }
          ]
        },
        { id: 'set_dup', name: '另一份', categoryId: 'cat_x', checks: [] }
      ]
    });
    expect(units.sets[0]?.categoryId).toBe('cat_x');
    const ids = units.sets[0]?.checks.map((check) => check.id) ?? [];
    expect(new Set(ids).size).toBe(3);
    expect(units.sets[0]?.name).toBe('工作 check');
    expect(units.sets[1]?.name).toBe('另一份');
  });

  test('缺少名称的分类 / check 集 / check 会被丢掉，关闭状态保留', () => {
    const units = normalizeCheckUnits({
      categories: [{ name: '' }, { id: 'cat_ok', name: '学习', icon: '' }],
      sets: [
        {
          name: '关闭的集',
          categoryId: 'cat_ok',
          enabled: false,
          checks: [{ title: '   ' }, { title: '有效' }]
        },
        { name: '', checks: [{ title: '没用' }] }
      ]
    });
    expect(units.categories).toHaveLength(1);
    expect(units.categories[0]?.icon).toBe('🗂');
    expect(units.sets).toHaveLength(1);
    expect(units.sets[0]?.enabled).toBe(false);
    expect(units.sets[0]?.checks.map((check) => check.title)).toEqual(['有效']);
  });
});
