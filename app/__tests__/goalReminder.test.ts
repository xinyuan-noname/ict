import { goalReminders } from '../src/model/goalReminder';
import { createDefaultStatistics, withGoal, withStatisticValue } from '../src/model/statistic';

describe('统计目标提醒', () => {
  test('只取开启的统计，按周期生成提醒行', () => {
    const water = withGoal(
      withStatisticValue(
        createDefaultStatistics().find((statistic) => statistic.name === '饮水')!,
        '2026-12-02',
        1500
      ),
      'day',
      2000
    );
    const exercise = withGoal(
      createDefaultStatistics().find((statistic) => statistic.name === '运动')!,
      'week',
      150
    );
    const reminders = goalReminders([water, exercise], '2026-12-02');
    expect(reminders).toHaveLength(2);
    expect(reminders[0]?.title).toBe('饮水 · 今日 2000 ml');
    expect(reminders[0]?.detail).toBe('1500 / 2000 ml');
    expect(reminders[0]?.met).toBe(false);
    expect(reminders[1]?.title).toBe('运动 · 本周 150 分钟');
    expect(reminders[1]?.detail).toContain('还没记录');
  });

  test('关闭的统计不生成提醒', () => {
    const water = {
      ...withGoal(
        createDefaultStatistics().find((statistic) => statistic.name === '饮水')!,
        'day',
        2000
      ),
      enabled: false
    };
    expect(goalReminders([water], '2026-12-02')).toEqual([]);
  });

  test('没有任何目标时不生成提醒', () => {
    expect(goalReminders(createDefaultStatistics(), '2026-12-02')).toEqual([]);
  });
});
