import {
  TEMP_TASK_MAX_TARGET,
  clampTempTarget,
  decrementTempTask,
  incrementTempTask,
  normalizeTempTask,
  normalizeTempTasks,
  tempTaskDone,
  tempTaskProgress,
  tempTaskRemaining,
  tempTaskStats,
  type TempTask
} from '../src/model/tempTask';
import { parseTempTasks } from '../src/check/tempTaskStore';

function task(overrides: Partial<TempTask> = {}): TempTask {
  return {
    id: 'tmp_1',
    day: '2026-11-29',
    title: '取快递',
    target: 3,
    doneCount: 0,
    createdAt: '2026-11-29T01:00:00.000Z',
    updatedAt: '2026-11-29T01:00:00.000Z',
    ...overrides
  };
}

describe('临时项模型', () => {
  test('今天次数限制在 1–99', () => {
    expect(clampTempTarget(0)).toBe(1);
    expect(clampTempTarget(-8)).toBe(1);
    expect(clampTempTarget(3.7)).toBe(3);
    expect(clampTempTarget(1000)).toBe(TEMP_TASK_MAX_TARGET);
    expect(clampTempTarget(Number.NaN)).toBe(1);
  });

  test('旧版 done 布尔字段迁移为目标 1 次', () => {
    expect(
      normalizeTempTask({ id: 'a', day: '2026-11-29', title: '取快递', done: true, createdAt: 'x' })
    ).toMatchObject({ target: 1, doneCount: 1 });
    expect(
      normalizeTempTask({ id: 'b', day: '2026-11-29', title: '取快递', done: false, createdAt: 'x' })
    ).toMatchObject({ target: 1, doneCount: 0 });
  });

  test('旧数据缺少 id / 日期 / 标题时丢弃', () => {
    expect(normalizeTempTask(null)).toBeNull();
    expect(normalizeTempTask({ day: '2026-11-29', title: '取快递' })).toBeNull();
    expect(normalizeTempTask({ id: 'a', day: 'not-a-day', title: '取快递' })).toBeNull();
    expect(normalizeTempTask({ id: 'b', day: '2026-11-29', title: '   ' })).toBeNull();
    expect(normalizeTempTasks([null, { id: 'c', day: '2026-11-29', title: '买水' }])).toHaveLength(1);
  });

  test('完成、剩余与进度按次数计算', () => {
    const item = task({ target: 4, doneCount: 1 });
    expect(tempTaskDone(item)).toBe(false);
    expect(tempTaskRemaining(item)).toBe(3);
    expect(tempTaskProgress(item)).toBe(0.25);
    expect(tempTaskDone({ ...item, doneCount: 4 })).toBe(true);
    expect(tempTaskRemaining({ ...item, doneCount: 4 })).toBe(0);
    expect(tempTaskProgress({ ...item, doneCount: 4 })).toBe(1);
  });

  test('打卡次数不会越过 0 或目标次数', () => {
    const start = task({ target: 2, doneCount: 1, updatedAt: 'old' });
    const up = incrementTempTask(start, 'now');
    expect(up.doneCount).toBe(2);
    expect(up.updatedAt).toBe('now');
    expect(incrementTempTask(up, 'later').doneCount).toBe(2);

    const down = decrementTempTask(start, 'now');
    expect(down.doneCount).toBe(0);
    expect(decrementTempTask(down, 'later').doneCount).toBe(0);
  });

  test('汇总同时给出件数与次数进度', () => {
    const stats = tempTaskStats([
      task({ id: 'a', target: 3, doneCount: 1 }),
      task({ id: 'b', target: 1, doneCount: 1 })
    ]);
    expect(stats).toEqual({
      totalItems: 2,
      doneItems: 1,
      totalTimes: 4,
      doneTimes: 2,
      ratio: 0.5
    });
    expect(tempTaskStats([]).ratio).toBe(0);
  });

  test('持久化读取兼容旧 JSON', () => {
    expect(parseTempTasks(null)).toEqual([]);
    expect(parseTempTasks('not-json')).toEqual([]);
    const parsed = parseTempTasks(
      JSON.stringify([
        { id: 'old', day: '2026-11-29', title: '旧条目', done: true, createdAt: 'x' },
        { id: 'bad' }
      ])
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ id: 'old', target: 1, doneCount: 1 });
  });
});
