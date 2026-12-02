import {
  activeItems,
  completionStreak,
  countItemsOfSet,
  createDefaultItemsState,
  createItem,
  createItemSet,
  deleteSetWithItems,
  isSetActive,
  itemsForCategories,
  itemsForCategory,
  itemsVisibleOn,
  monthCompletedByDay,
  normalizeItemsState,
  overdueItems,
  plannedOn,
  removeCategory,
  scheduleText,
  scheduledOn,
  sortItems,
  toggleItemDone,
  visibleInItemsOn,
  withItemDone,
  DEFAULT_ITEM_CATEGORIES,
  type Item
} from '../src/model/item';

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 'i1',
    title: '完成第一章·笔记',
    categoryIds: ['cat_study'],
    createdAt: '2026-12-02T00:00:00.000Z',
    ...overrides
  };
}

describe('条目模型', () => {
  test('默认类别为工作 / 学习 / 生活，没有默认条目', () => {
    const state = createDefaultItemsState();
    expect(state.categories.map((category) => category.name)).toEqual(
      DEFAULT_ITEM_CATEGORIES.map((category) => category.name)
    );
    expect(state.items).toEqual([]);
    expect(state.sets).toEqual([]);
  });

  test('新建条目会裁剪标题、去重类别', () => {
    const created = createItem({
      title: '  完成第一章·笔记  ',
      categoryIds: ['cat_study', 'cat_study', 'cat_work'],
      setId: 'set_1',
      dueDay: '2026-12-05',
      note: '先看例题'
    });
    expect(created.title).toBe('完成第一章·笔记');
    expect(created.categoryIds).toEqual(['cat_study', 'cat_work']);
    expect(created.setId).toBe('set_1');
    expect(created.dueDay).toBe('2026-12-05');
    expect(created.note).toBe('先看例题');
    expect(created.id).toMatch(/^item_/);
    expect(createItem({ title: '   ' }).title).toBe('未命名条目');
  });

  test('新建清单与完成状态切换不修改原对象', () => {
    const set = createItemSet({ name: ' 12 章复习 ', icon: '📚', description: '专业课' });
    expect(set.name).toBe('12 章复习');
    expect(set.description).toBe('专业课');

    const base = item();
    const done = withItemDone(base, '2026-12-02', true);
    expect(done.doneDay).toBe('2026-12-02');
    expect(base.doneDay).toBeUndefined();
    expect(withItemDone(done, '2026-12-02', true)).toBe(done);

    const undone = withItemDone(done, '2026-12-02', false);
    expect(undone.doneDay).toBeUndefined();
    expect(toggleItemDone(base, '2026-12-02').doneDay).toBe('2026-12-02');
  });

  test('未完成在前，按计划日排序，已完成按完成日倒序', () => {
    const items = [
      item({ id: 'a', doneDay: '2026-12-01' }),
      item({ id: 'b', dueDay: '2026-12-05' }),
      item({ id: 'c', dueDay: '2026-12-03' }),
      item({ id: 'd', doneDay: '2026-12-02' }),
      item({ id: 'e' })
    ];
    expect(sortItems(items).map((entry) => entry.id)).toEqual(['c', 'b', 'e', 'd', 'a']);
  });

  test('多类别筛选与未分类筛选', () => {
    const items = [
      item({ id: 'a', categoryIds: ['cat_study', 'cat_work'] }),
      item({ id: 'b', categoryIds: ['cat_work'] }),
      item({ id: 'c', categoryIds: [] })
    ];
    expect(itemsForCategory(items, '').map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
    expect(itemsForCategory(items, 'cat_work').map((entry) => entry.id)).toEqual(['a', 'b']);
    expect(itemsForCategory(items, 'cat_study').map((entry) => entry.id)).toEqual(['a']);
    expect(itemsForCategory(items, '__none__').map((entry) => entry.id)).toEqual(['c']);
  });

  test('清单进度只统计归属该集合的条目', () => {
    const state = {
      categories: createDefaultItemsState().categories,
      sets: [createItemSet({ name: '复习', icon: '📚' })],
      items: [
        item({ id: 'a', setId: 'set_x', doneDay: '2026-12-01' }),
        item({ id: 'b', setId: 'set_x' }),
        item({ id: 'c' })
      ]
    };
    expect(countItemsOfSet(state, 'set_x')).toEqual({ done: 1, total: 2 });
  });

  test('日历：按完成日汇总，计划条目排除已完成', () => {
    const items = [
      item({ id: 'a', doneDay: '2026-12-02' }),
      item({ id: 'b', doneDay: '2026-12-02' }),
      item({ id: 'c', dueDay: '2026-12-02' }),
      item({ id: 'd', dueDay: '2026-12-02', doneDay: '2026-12-01' })
    ];
    expect(monthCompletedByDay(items, '2026-12')).toEqual({
      '2026-12-02': 2,
      '2026-12-01': 1
    });
    expect(plannedOn(items, '2026-12-02').map((entry) => entry.id)).toEqual(['c']);
  });

  test('连续完成天数从今天往前数', () => {
    const items = [
      item({ id: 'a', doneDay: '2026-12-02' }),
      item({ id: 'b', doneDay: '2026-12-01' }),
      item({ id: 'c', doneDay: '2026-11-30' }),
      item({ id: 'd', doneDay: '2026-11-28' })
    ];
    expect(completionStreak(items, '2026-12-02')).toBe(3);
    expect(completionStreak(items, '2026-12-05')).toBe(0);
  });

  test('删除类别只移除关联，不删除条目；删除清单会一并删除条目', () => {
    const items = [
      item({ id: 'a', categoryIds: ['cat_study', 'cat_work'] }),
      item({ id: 'b', setId: 'set_x' })
    ];
    const withoutCategory = removeCategory(items, 'cat_study');
    expect(withoutCategory[0]?.categoryIds).toEqual(['cat_work']);
    expect(withoutCategory).toHaveLength(2);

    const state = {
      categories: createDefaultItemsState().categories,
      sets: [createItemSet({ name: '待删清单', icon: '📚' })],
      items
    };
    const setId = state.sets[0]!.id;
    const withSet = {
      ...state,
      items: [items[0]!, { ...items[1]!, setId }]
    };
    const deleted = deleteSetWithItems(withSet, setId);
    expect(deleted.sets).toEqual([]);
    expect(deleted.items.map((entry) => entry.id)).toEqual(['a']);
    expect(deleted.categories).toEqual(state.categories);
  });
});

describe('条目数据清洗', () => {
  test('坏数据补默认类别，并保留有效条目', () => {
    const state = normalizeItemsState({
      categories: [{ id: 'c1', name: '学习', icon: '' }],
      sets: [{ id: 's1', name: '复习', icon: '' }],
      items: [
        { id: 'i1', title: '第一章', categoryIds: ['c1', 'missing'], setId: 's1' },
        { id: 'i1', title: '重复 id', categoryIds: [] },
        { title: '   ' }
      ]
    });
    expect(state.categories).toHaveLength(1);
    expect(state.categories[0]?.icon).toBe('🗂');
    expect(state.items).toHaveLength(2);
    expect(state.items[0]?.categoryIds).toEqual(['c1']);
    expect(state.items[0]?.setId).toBe('s1');
    expect(state.items[1]?.id).not.toBe('i1');
  });

  test('没有类别时补默认类别；未知 setId 会被丢弃', () => {
    const state = normalizeItemsState({
      items: [
        {
          title: '任务',
          categoryIds: ['nope'],
          setId: 'missing',
          dueDay: 'bad',
          doneDay: '2026-12-02'
        }
      ]
    });
    expect(state.categories).toHaveLength(3);
    expect(state.items[0]?.categoryIds).toEqual([]);
    expect(state.items[0]?.setId).toBeUndefined();
    expect(state.items[0]?.dueDay).toBeUndefined();
    expect(state.items[0]?.doneDay).toBe('2026-12-02');
  });
});

describe('多选筛选、清单完成时间与过期', () => {
  test('多选类别筛选取并集，未分类可以一起选', () => {
    const items = [
      item({ id: 'a', categoryIds: ['c1'] }),
      item({ id: 'b', categoryIds: ['c2'] }),
      item({ id: 'c', categoryIds: [] })
    ];
    expect(itemsForCategories(items, ['c1', 'c2']).map((entry) => entry.id)).toEqual([
      'a',
      'b'
    ]);
    expect(
      itemsForCategories(items, ['__none__', 'c1']).map((entry) => entry.id)
    ).toEqual(['a', 'c']);
    expect(itemsForCategories(items, [])).toHaveLength(3);
  });

  test('完成时间当天仍有效，次日清单与条目从条目/日历隐藏', () => {
    const set = createItemSet({
      name: '期末复习',
      icon: '📚',
      categoryId: 'cat_study',
      deadline: '2026-12-02'
    });
    const state = {
      categories: [...DEFAULT_ITEM_CATEGORIES],
      sets: [set],
      items: [item({ setId: set.id })]
    };
    expect(isSetActive(set, '2026-12-02')).toBe(true);
    expect(isSetActive(set, '2026-12-03')).toBe(false);
    expect(activeItems(state, '2026-12-02')).toHaveLength(1);
    expect(activeItems(state, '2026-12-03')).toHaveLength(0);
    expect(set.categoryId).toBe('cat_study');
  });

  test('过期条目 = 未完成且计划日早于今天', () => {
    const items = [
      item({ id: 'late', dueDay: '2026-12-01' }),
      item({ id: 'today', dueDay: '2026-12-02' }),
      item({ id: 'done', dueDay: '2026-12-01', doneDay: '2026-12-01' }),
      item({ id: 'later', dueDay: '2026-12-03' })
    ];
    expect(overdueItems(items, '2026-12-02').map((entry) => entry.id)).toEqual(['late']);
  });

  test('清洗数据保留清单共享类别与完成时间，未知类别会去掉', () => {
    const state = normalizeItemsState({
      categories: [{ id: 'c1', name: '学习', icon: '📚' }],
      sets: [
        { id: 's1', name: '清单', categoryId: 'c1', deadline: '2026-12-31' },
        { id: 's2', name: '清单2', categoryId: 'missing', deadline: 'bad' }
      ],
      items: []
    });
    expect(state.sets[0]?.categoryId).toBe('c1');
    expect(state.sets[0]?.deadline).toBe('2026-12-31');
    expect(state.sets[1]?.categoryId).toBeUndefined();
    expect(state.sets[1]?.deadline).toBeUndefined();
  });
});

describe('清单安排与日历时段', () => {
  test('未安排的清单条目不出现在条目页，安排日才出现', () => {
    const unscheduled = item({ id: 'u', setId: 's1' });
    const scheduled = item({
      id: 's',
      setId: 's1',
      scheduleDays: ['2026-12-03', '2026-12-05'],
      slot: 'morning'
    });
    const standalone = item({ id: 'n', setId: undefined });
    expect(visibleInItemsOn(unscheduled, '2026-12-03')).toBe(false);
    expect(visibleInItemsOn(scheduled, '2026-12-03')).toBe(true);
    expect(visibleInItemsOn(scheduled, '2026-12-04')).toBe(false);
    expect(visibleInItemsOn(standalone, '2026-12-04')).toBe(true);
    expect(
      itemsVisibleOn([unscheduled, scheduled, standalone], '2026-12-03').map(
        (entry) => entry.id
      )
    ).toEqual(['s', 'n']);
    expect(scheduleText(scheduled)).toContain('12月3日');
    expect(scheduleText(scheduled)).toContain('早上');
  });

  test('安排日完成后不再出现在后续安排日', () => {
    const scheduled = item({
      id: 's',
      setId: 's1',
      scheduleDays: ['2026-12-03', '2026-12-05'],
      slot: 'afternoon',
      doneDay: '2026-12-03'
    });
    expect(visibleInItemsOn(scheduled, '2026-12-03')).toBe(true);
    expect(visibleInItemsOn(scheduled, '2026-12-05')).toBe(false);
  });

  test('安排日全部过去才算过期', () => {
    const scheduled = item({
      id: 's',
      setId: 's1',
      scheduleDays: ['2026-12-01', '2026-12-05']
    });
    expect(overdueItems([scheduled], '2026-12-03')).toHaveLength(0);
    expect(overdueItems([scheduled], '2026-12-06')).toHaveLength(1);
    expect(scheduledOn([scheduled], '2026-12-05')).toHaveLength(1);
  });

  test('清洗保留安排日期与时段', () => {
    const state = normalizeItemsState({
      categories: [{ id: 'c1', name: '学习', icon: '📚' }],
      sets: [{ id: 's1', name: '清单' }],
      items: [
        {
          title: '安排条目',
          setId: 's1',
          scheduleDays: ['2026-12-05', '2026-12-03', 'bad', '2026-12-03'],
          slot: 'evening'
        }
      ]
    });
    expect(state.items[0]?.scheduleDays).toEqual(['2026-12-03', '2026-12-05']);
    expect(state.items[0]?.slot).toBe('evening');
  });
});
