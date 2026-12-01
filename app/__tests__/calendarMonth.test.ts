import {
  MONTH_WEEKDAYS,
  dayLabel,
  daysInMonth,
  isFutureDay,
  monthCells,
  monthOf,
  monthTitle,
  shiftMonth,
  weekdayLabel
} from '../src/model/calendarMonth';

describe('日历月视图', () => {
  test('2026-12 从周一格开始，固定 42 格', () => {
    const cells = monthCells('2026-12');
    expect(cells).toHaveLength(42);
    expect(cells[0]?.day).toBe('2026-11-30');
    expect(cells[0]?.inMonth).toBe(false);
    expect(cells[0]?.weekday).toBe(0);
    expect(cells[1]?.day).toBe('2026-12-01');
    expect(cells[1]?.inMonth).toBe(true);
    expect(cells[1]?.weekday).toBe(1);
    expect(cells[31]?.day).toBe('2026-12-31');
    expect(cells[31]?.inMonth).toBe(true);
    expect(cells[32]?.day).toBe('2027-01-01');
    expect(cells[32]?.inMonth).toBe(false);
  });

  test('2027-01 的 1 号是周五，前面补 4 天', () => {
    const cells = monthCells('2027-01');
    expect(cells[0]?.day).toBe('2026-12-28');
    expect(cells[4]?.day).toBe('2027-01-01');
    expect(cells[4]?.weekday).toBe(4);
  });

  test('闰年 2 月天数正确', () => {
    expect(daysInMonth('2024-02')).toBe(29);
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2026-12')).toBe(31);
  });

  test('月份加减跨年', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 12)).toBe('2027-12');
    expect(shiftMonth('2026-06', -18)).toBe('2024-12');
  });

  test('标题与日期文案', () => {
    expect(monthTitle('2026-12')).toBe('2026年12月');
    expect(monthOf('2026-12-02')).toBe('2026-12');
    expect(dayLabel('2026-12-02')).toBe('12月2日');
    expect(weekdayLabel('2026-12-02')).toBe('周三');
    expect(weekdayLabel('bad')).toBe('');
    expect(MONTH_WEEKDAYS).toEqual(['一', '二', '三', '四', '五', '六', '日']);
  });

  test('未来日期按 ISO 字符串比较', () => {
    expect(isFutureDay('2026-12-03', '2026-12-02')).toBe(true);
    expect(isFutureDay('2026-12-02', '2026-12-02')).toBe(false);
    expect(isFutureDay('2026-12-01', '2026-12-02')).toBe(false);
  });
});
