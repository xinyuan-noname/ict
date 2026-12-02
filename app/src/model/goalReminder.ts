import {
  goalProgress,
  goalsOf,
  periodLabel,
  type StatGoal,
  type Statistic
} from './statistic';

/** 统计目标在「条目」页里的提醒行；不产生 check 记录，只做提醒。 */
export interface GoalReminder {
  statistic: Statistic;
  goal: StatGoal;
  value: number;
  hasValue: boolean;
  met: boolean;
  ratio: number;
  title: string;
  detail: string;
}

export function goalReminders(
  statistics: readonly Statistic[],
  today: string
): GoalReminder[] {
  const reminders: GoalReminder[] = [];
  for (const statistic of statistics) {
    if (!statistic.enabled) {
      continue;
    }
    for (const goal of goalsOf(statistic)) {
      const progress = goalProgress(statistic, goal, today);
      reminders.push({
        statistic,
        goal,
        value: progress.value,
        hasValue: progress.hasValue,
        met: progress.met,
        ratio: progress.ratio,
        title: `${statistic.name} · ${periodLabel(goal.period)} ${goal.target} ${statistic.unit}`,
        detail: progress.hasValue
          ? `${Math.round(progress.value)} / ${goal.target} ${statistic.unit}`
          : `还没记录 · 目标 ${goal.target} ${statistic.unit}`
      });
    }
  }
  return reminders;
}
