/**
 * @jest-environment jsdom
 */
import React from 'react';
import { AppRegistry } from 'react-native';
import { CheckStore } from '../../src/check/checkStore';
import { CheckShell } from '../../src/screens/CheckShell';
import type { CheckApi } from '../../src/api/checkApi';
import { businessToday } from '../../src/model/waterGoal';
import { monthOf, monthTitle } from '../../src/model/calendarMonth';

function mountShell(): HTMLElement {
  document.body.innerHTML = '<div id="root"></div>';
  const root = document.getElementById('root') as HTMLElement;
  const store = new CheckStore({ api: {} as unknown as CheckApi, getToken: () => null });
  const Shell = (): React.JSX.Element => (
    <CheckShell store={store} isGuest displayName="游客" onExit={() => undefined} />
  );
  AppRegistry.registerComponent('Shell', () => Shell);
  AppRegistry.runApplication('Shell', { rootTag: root });
  return root;
}

async function wait(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function nodeByText(root: HTMLElement, text: string): HTMLElement | undefined {
  return Array.from(root.querySelectorAll('[role="button"]')).find((el) =>
    (el.textContent ?? '').includes(text)
  ) as HTMLElement | undefined;
}

function nodeByLabel(root: HTMLElement, label: string): HTMLElement | undefined {
  return (root.querySelector(`[aria-label="${label}"]`) as HTMLElement | null) ?? undefined;
}

function tabByLabel(root: HTMLElement, label: string): HTMLElement | undefined {
  const bar = root.querySelector('[data-testid="bottom-tabs"]');
  if (!bar) {
    return undefined;
  }
  return Array.from(bar.querySelectorAll('[role="button"]')).find((el) =>
    (el.textContent ?? '').includes(label)
  ) as HTMLElement | undefined;
}

describe('新信息架构', () => {
  test('底部只有 今日 / 日历 / 统计 / 我的', async () => {
    const root = mountShell();
    await wait(250);

    const bar = root.querySelector('[data-testid="bottom-tabs"]') as HTMLElement;
    expect(bar).toBeTruthy();
    const text = bar.textContent ?? '';
    expect(text).toContain('今日');
    expect(text).toContain('日历');
    expect(text).toContain('统计');
    expect(text).toContain('我的');
    expect(text).not.toContain('清单');
    expect(text).not.toContain('洞察');
  });

  test('今日页是 check 的空态，不再有内置清单', async () => {
    const root = mountShell();
    await wait(250);
    const text = root.textContent ?? '';
    expect(text).toContain('今日');
    expect(text).toContain('还没有 check 集');
    expect(text).not.toContain('喝水');
    expect(text).not.toContain('服药');
  });

  test('中间是日历：进入后显示当月月历', async () => {
    const root = mountShell();
    await wait(250);
    tabByLabel(root, '日历')?.click();
    await wait(200);

    const text = root.textContent ?? '';
    expect(text).toContain(monthTitle(monthOf(businessToday())));
    expect(text).toContain('本月');
    expect(text).toContain('连续打卡');
    expect(text).toContain('完成');
  });

  test('统计页可新建统计，且与今日 check 分开', async () => {
    const root = mountShell();
    await wait(250);
    tabByLabel(root, '统计')?.click();
    await wait(200);

    const text = root.textContent ?? '';
    expect(text).toContain('每日记录');
    expect(text).toContain('还没有统计');
    expect(text).toContain('＋ 新建统计');
    expect(text).not.toContain('今日 check');
  });

  test('齿轮进入管理，可新建 check 集', async () => {
    const root = mountShell();
    await wait(250);
    nodeByLabel(root, '管理 check 集')?.click();
    await wait(200);

    let text = root.textContent ?? '';
    expect(text).toContain('check 集（0）');
    expect(text).toContain('分类（1）');
    expect(text).toContain('还没有 check 集');

    nodeByText(root, '＋ 新建 check 集')?.click();
    await wait(200);
    text = root.textContent ?? '';
    expect(text).toContain('新建 check 集');
    expect(text).toContain('check 条目');
    expect(root.querySelector('[data-testid="bottom-tabs"]')).toBeNull();
  });

  test('「我的」仍保留身体档案与日历设置', async () => {
    const root = mountShell();
    await wait(250);
    tabByLabel(root, '我的')?.click();
    await wait(200);

    const text = root.textContent ?? '';
    expect(text).toContain('身体档案');
    expect(text).toContain('华为日历');
  });
});
