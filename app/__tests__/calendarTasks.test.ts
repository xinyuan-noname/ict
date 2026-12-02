import { buildCalendarEvents, itemEventSid } from '../src/calendar/calendarTasks';
import type { Item } from '../src/model/item';

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 'i1',
    title: '完成第一章·笔记',
    categoryIds: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides
  };
}

describe('条目写入系统日历', () => {
  test('有计划日且未完成的条目写成全天事件', () => {
    const events = buildCalendarEvents([item({ dueDay: '2026-12-05', note: '先看例题' })]);
    expect(events).toEqual([
      {
        sid: itemEventSid('i1'),
        title: '完成第一章·笔记',
        day: '2026-12-05',
        description: '条目 · 先看例题'
      }
    ]);
  });

  test('跳过已完成、无计划日、非法日期和空标题', () => {
    const events = buildCalendarEvents([
      item({ id: 'done', dueDay: '2026-12-05', doneDay: '2026-12-04' }),
      item({ id: 'nodue' }),
      item({ id: 'bad', dueDay: '12月5日' }),
      item({ id: 'empty', title: '   ', dueDay: '2026-12-05' })
    ]);
    expect(events).toEqual([]);
  });

  test('按日期升序、同天按标题排序，sid 不重复', () => {
    const events = buildCalendarEvents([
      item({ id: 'late', title: 'B 任务', dueDay: '2026-12-31' }),
      item({ id: 'early', title: 'A 任务', dueDay: '2026-12-01' }),
      item({ id: 'same', title: 'A 任务', dueDay: '2026-12-01' })
    ]);
    expect(events.map((event) => event.day)).toEqual([
      '2026-12-01',
      '2026-12-01',
      '2026-12-31'
    ]);
    expect(events[0]?.title).toBe('A 任务');
    expect(events[0]?.sid).toBe(itemEventSid('early'));

    const duplicated = buildCalendarEvents([
      item({ id: 'dup', dueDay: '2026-12-01' }),
      item({ id: 'dup', dueDay: '2026-12-01' })
    ]);
    expect(duplicated).toHaveLength(1);
  });
});
