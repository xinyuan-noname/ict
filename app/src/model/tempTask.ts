// 临时项：只对当天生效、按「今天需要做几次」打卡的轻量清单。
// 纯函数集中在这里，存储层与页面只负责读写与渲染。

export const TEMP_TASK_MAX_TARGET = 99;
export const TEMP_TASK_MAX_TITLE = 30;
export const TEMP_TASK_MAX_NOTE = 40;
export const TEMP_TARGET_PRESETS = [1, 2, 3, 5, 8] as const;

export interface TempTask {
  id: string;
  /** 业务日 YYYY-MM-DD */
  day: string;
  title: string;
  /** 今天计划完成次数，1–99 */
  target: number;
  /** 今天已记录次数，0–target */
  doneCount: number;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TempTaskStats {
  totalItems: number;
  doneItems: number;
  totalTimes: number;
  doneTimes: number;
  /** 按次数计算的完成比例，0–1 */
  ratio: number;
}

export function clampTempTarget(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.min(TEMP_TASK_MAX_TARGET, Math.max(1, Math.floor(value)));
}

export function tempTaskDone(task: TempTask): boolean {
  return task.doneCount >= task.target;
}

export function tempTaskRemaining(task: TempTask): number {
  return Math.max(0, task.target - task.doneCount);
}

export function tempTaskProgress(task: TempTask): number {
  return task.target > 0 ? Math.min(1, Math.max(0, task.doneCount / task.target)) : 0;
}

export function tempTaskStats(tasks: TempTask[]): TempTaskStats {
  const totalItems = tasks.length;
  const doneItems = tasks.filter(tempTaskDone).length;
  const totalTimes = tasks.reduce((sum, task) => sum + task.target, 0);
  const doneTimes = tasks.reduce((sum, task) => sum + Math.min(task.doneCount, task.target), 0);
  return {
    totalItems,
    doneItems,
    totalTimes,
    doneTimes,
    ratio: totalTimes > 0 ? doneTimes / totalTimes : 0
  };
}

export function incrementTempTask(task: TempTask, now = new Date().toISOString()): TempTask {
  if (tempTaskDone(task)) {
    return task;
  }
  return { ...task, doneCount: Math.min(task.target, task.doneCount + 1), updatedAt: now };
}

export function decrementTempTask(task: TempTask, now = new Date().toISOString()): TempTask {
  if (task.doneCount <= 0) {
    return task;
  }
  return { ...task, doneCount: Math.max(0, task.doneCount - 1), updatedAt: now };
}

function readString(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function readNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * 兼容旧版本数据：旧条目只有 done: boolean。
 * 旧 done=true 迁移为 target=1 / doneCount=1，done=false 迁移为 target=1 / doneCount=0。
 */
export function normalizeTempTask(raw: unknown): TempTask | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const id = typeof record.id === 'string' ? record.id : '';
  const day = typeof record.day === 'string' ? record.day : '';
  const title = readString(record.title, TEMP_TASK_MAX_TITLE);
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !title) {
    return null;
  }

  const legacyDone = record.done === true;
  const target = clampTempTarget(readNumber(record.target) ?? 1);
  const doneRaw = readNumber(record.doneCount) ?? (legacyDone ? target : 0);
  const doneCount = Math.max(0, Math.min(target, Math.floor(doneRaw)));
  const note = readString(record.note, TEMP_TASK_MAX_NOTE);
  const createdAt =
    typeof record.createdAt === 'string' && record.createdAt
      ? record.createdAt
      : new Date().toISOString();
  const updatedAt =
    typeof record.updatedAt === 'string' && record.updatedAt ? record.updatedAt : createdAt;

  return {
    id,
    day,
    title,
    target,
    doneCount,
    ...(note ? { note } : {}),
    createdAt,
    updatedAt
  };
}

export function normalizeTempTasks(raw: unknown): TempTask[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((item) => {
    const normalized = normalizeTempTask(item);
    return normalized ? [normalized] : [];
  });
}
