import { buildCalendarEvents, planEventSid, tempEventSid } from '../src/calendar/calendarTasks';
import type { CustomPlan, CustomPlanState } from '../src/model/customPlan';
import type { TempTask } from '../src/model/tempTask';

function planState(overrides: Partial<CustomPlan> = {}): CustomPlanState {
  return {
    plan: {
      id: 'plan_a',
      title: '毕业论文初稿',
      icon: '📄',
      description: '',
      skills: [],
      mode: 'deadline',
      deadline: '2026-12-20',
      ...overrides
    },
    itemProgress: {},
    itemTargets: {},
    dailyBySkill: {},
    targetsBySkill: {},
    periodsBySkill: {}
  };
}

function tempTask(overrides: Partial<TempTask> = {}): TempTask {
  return {
    id: 'tmp_1',
    day: '2026-11-29',
    title: '交实验报告',
    target: 1,
    doneCount: 0,
    createdAt: '2026-11-29T01:00:00.000Z',
    updatedAt: '2026-11-29T01:00:00.000Z',
    ...overrides
  };
}

describe('buildCalendarEvents', () => {
  it('把截止型清单写成截止日当天的全天事件', () => {
    const events = buildCalendarEvents([planState()], [], '2026-11-29');
    expect(events).toEqual([
      {
        sid: planEventSid('plan_a'),
        title: '毕业论文初稿',
        day: '2026-12-20',
        description: '清单截止 · 来自 checkism'
      }
    ]);
  });

  it('跳过无截止日期、已完成、已归档和缺日期的清单', () => {
    const events = buildCalendarEvents(
      [
        planState({ id: 'p1', mode: 'recurring', deadline: undefined }),
        planState({ id: 'p2', completedAt: '2026-11-20T00:00:00.000Z' }),
        planState({ id: 'p3', archivedAt: '2026-11-20T00:00:00.000Z' }),
        planState({ id: 'p4', deadline: '12月20日' }),
        planState({ id: 'p5', deadline: undefined }),
        planState({ id: 'p6', title: '   ' })
      ],
      [],
      '2026-11-29'
    );
    expect(events).toEqual([]);
  });

  it('只把今天未完成的临时项写进日历', () => {
    const events = buildCalendarEvents(
      [],
      [
        tempTask({ id: 'a' }),
        tempTask({ id: 'b', doneCount: 1 }),
        tempTask({ id: 'c', day: '2026-11-28' }),
        tempTask({ id: 'd', note: '用花江报告模板' })
      ],
      '2026-11-29'
    );
    expect(events.map((item) => item.sid)).toEqual([
      tempEventSid('a'),
      tempEventSid('d')
    ]);
    expect(events[0]?.day).toBe('2026-11-29');
    expect(events[1]?.description).toBe('临时项 · 用花江报告模板');
  });

  it('同一天按标题排序、跨天按日期升序，且 sid 不重复', () => {
    const events = buildCalendarEvents(
      [planState({ id: 'late', title: 'B 任务', deadline: '2026-12-31' }), planState({ id: 'early', title: 'A 任务', deadline: '2026-12-01' })],
      [tempTask({ id: 'x', title: 'A 任务' })],
      '2026-11-29'
    );
    expect(events.map((item) => item.day)).toEqual(['2026-11-29', '2026-12-01', '2026-12-31']);

    const duplicated = buildCalendarEvents(
      [],
      [tempTask({ id: 'dup' }), tempTask({ id: 'dup' })],
      '2026-11-29'
    );
    expect(duplicated).toHaveLength(1);
  });
});
