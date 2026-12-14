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
  localStorage.clear();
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

function buttons(): HTMLElement[] {
  return Array.from(document.body.querySelectorAll('[role="button"]')) as HTMLElement[];
}

function buttonByText(text: string, exact = false): HTMLElement | undefined {
  return buttons().find((el) => {
    const content = el.textContent ?? '';
    return exact ? content === text : content.includes(text);
  });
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

function closeSheet(): void {
  const closes = buttons().filter((el) => (el.textContent ?? '').trim() === '✕');
  closes[closes.length - 1]?.click();
}

function typeInto(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('五部分信息架构', () => {
  test('底部是 条目 / 日历 / 清单 / 统计 / 我的', async () => {
    const root = mountShell();
    await wait(300);

    const bar = root.querySelector('[data-testid="bottom-tabs"]') as HTMLElement;
    expect(bar).toBeTruthy();
    const text = bar.textContent ?? '';
    expect(text).toContain('条目');
    expect(text).toContain('日历');
    expect(text).toContain('清单');
    expect(text).toContain('统计');
    expect(text).toContain('我的');
    expect(text).not.toContain('今日');
    expect(text).not.toContain('洞察');
  });

  test('条目页：空态、类别筛选入口，没有临时项', async () => {
    const root = mountShell();
    await wait(300);
    const text = root.textContent ?? '';
    expect(text).toContain('还没有条目');
    expect(text).toContain('类别筛选');
    expect(text).toContain('全部');
    expect(text).not.toContain('临时项');
  });

  test('日历与清单是分开的两页', async () => {
    const root = mountShell();
    await wait(300);

    tabByLabel(root, '日历')?.click();
    await wait(250);
    let text = root.textContent ?? '';
    expect(text).toContain(monthTitle(monthOf(businessToday())));
    expect(text).toContain('连续完成');
    expect(text).toContain('还没有条目');

    tabByLabel(root, '清单')?.click();
    await wait(250);
    text = root.textContent ?? '';
    expect(text).toContain('清单');
    expect(text).toContain('还没有清单');
    expect(text).toContain('每章拆成');
  });

  test('统计页默认身高 / 体重 / 饮水 / 运动，且没有「每日记录」', async () => {
    const root = mountShell();
    await wait(300);
    tabByLabel(root, '统计')?.click();
    await wait(250);

    const text = root.textContent ?? '';
    expect(text).toContain('身高');
    expect(text).toContain('体重');
    expect(text).toContain('饮水');
    expect(text).toContain('运动');
    expect(text).not.toContain('按日 / 周 / 月 / 季回看记录趋势');
    expect(text).not.toContain('我的统计');
    expect(text).not.toContain('自定义统计');
    expect(text).not.toContain('已关闭');
    expect(text).not.toContain('项开启');
    expect(text).not.toContain('每日记录');
    expect(text).toContain('最近 7 天');
  });

  test('日历点新建条目直接打开新建栏', async () => {
    const root = mountShell();
    await wait(300);
    tabByLabel(root, '日历')?.click();
    await wait(250);
    buttonByText('＋ 新建条目')?.click();
    await wait(250);
    expect(document.body.textContent ?? '').not.toContain('类别筛选');
    const titleInput = document.querySelector(
      'input[placeholder="如：完成第一章·笔记"]'
    ) as HTMLInputElement | null;
    expect(titleInput).toBeTruthy();
    if (titleInput) {
      typeInto(titleInput, '日历新建');
    }
    buttonByText('添加条目', true)?.click();
    await wait(300);
    expect(root.textContent ?? '').toContain('日历新建');
    expect(root.textContent ?? '').toContain('计划条目');
  });

  test('齿轮打开类别管理，默认有工作 / 学习 / 生活', async () => {
    const root = mountShell();
    await wait(300);
    (root.querySelector('[aria-label="管理类别"]') as HTMLElement).click();
    await wait(250);

    const text = document.body.textContent ?? '';
    expect(text).toContain('条目可以多选类别');
    expect(text).toContain('工作');
    expect(text).toContain('学习');
    expect(text).toContain('生活');
    expect(text).toContain('＋ 新建类别');
  });

  test('齿轮设置随当前页变化', async () => {
    const root = mountShell();
    await wait(300);

    (root.querySelector('[aria-label="管理类别"]') as HTMLElement)?.click();
    await wait(200);
    expect(document.body.textContent ?? '').toContain('条目可以多选类别');
    closeSheet();
    await wait(200);

    tabByLabel(root, '日历')?.click();
    await wait(200);
    (root.querySelector('[aria-label="日历设置"]') as HTMLElement)?.click();
    await wait(200);
    expect(document.body.textContent ?? '').toContain('显示这天完成');
    closeSheet();
    await wait(200);

    tabByLabel(root, '清单')?.click();
    await wait(200);
    (root.querySelector('[aria-label="清单设置"]') as HTMLElement)?.click();
    await wait(200);
    expect(document.body.textContent ?? '').toContain('显示已结束清单');
    closeSheet();
    await wait(200);

    tabByLabel(root, '统计')?.click();
    await wait(200);
    (root.querySelector('[aria-label="统计设置"]') as HTMLElement)?.click();
    await wait(200);
    expect(document.body.textContent ?? '').toContain('默认统计');
    closeSheet();
    await wait(200);

    tabByLabel(root, '我的')?.click();
    await wait(200);
    expect(root.querySelector('[aria-label="统计设置"]')).toBeNull();
  });

  test('统计设置里关闭后，统计页不再显示该项', async () => {
    const root = mountShell();
    await wait(300);
    tabByLabel(root, '统计')?.click();
    await wait(250);
    expect(root.textContent ?? '').toContain('饮水');
    (root.querySelector('[aria-label="统计设置"]') as HTMLElement)?.click();
    await wait(250);
    const switches = Array.from(
      document.body.querySelectorAll('[role="switch"]')
    ) as HTMLElement[];
    expect(switches.length).toBe(4);
    switches[2]?.click();
    await wait(300);
    closeSheet();
    await wait(250);
    expect(root.textContent ?? '').not.toContain('饮水');
    expect(document.body.textContent ?? '').not.toContain('已关闭');
  });

  test('「我的」仍保留身体档案与日历设置', async () => {
    const root = mountShell();
    await wait(300);
    tabByLabel(root, '我的')?.click();
    await wait(250);

    const text = root.textContent ?? '';
    expect(text).toContain('身体档案');
    expect(text).toContain('华为日历');
  });
});
