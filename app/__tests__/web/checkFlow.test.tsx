/**
 * @jest-environment jsdom
 */
import React from 'react';
import { AppRegistry } from 'react-native';
import { CheckStore } from '../../src/check/checkStore';
import { CheckShell } from '../../src/screens/CheckShell';
import type { CheckApi } from '../../src/api/checkApi';

function mountShell(): HTMLElement {
  document.body.innerHTML = '<div id="root"></div>';
  const root = document.getElementById('root') as HTMLElement;
  const store = new CheckStore({ api: {} as unknown as CheckApi, getToken: () => null });
  const Shell = (): React.JSX.Element => (
    <CheckShell store={store} isGuest displayName="游客" onExit={() => undefined} />
  );
  AppRegistry.registerComponent('Flow', () => Shell);
  AppRegistry.runApplication('Flow', { rootTag: root });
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

function tab(root: HTMLElement, label: string): HTMLElement | undefined {
  const bar = root.querySelector('[data-testid="bottom-tabs"]');
  return bar
    ? (Array.from(bar.querySelectorAll('[role="button"]')).find((el) =>
        (el.textContent ?? '').includes(label)
      ) as HTMLElement | undefined)
    : undefined;
}

function typeInto(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto =
    input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('核心闭环：建 check 集 → 勾选 → 日历 → 统计', () => {
  test('手动创建 check 集并完成一次打卡，在日历里可见', async () => {
    const root = mountShell();
    await wait(300);

    // 管理入口 → 新建 check 集
    (root.querySelector('[aria-label="管理 check 集"]') as HTMLElement).click();
    await wait(200);
    buttonByText('＋ 新建 check 集')?.click();
    await wait(200);

    const nameInput = root.querySelector('input[placeholder="如：早晨流程"]') as HTMLInputElement;
    expect(nameInput).toBeTruthy();
    typeInto(nameInput, '早晨流程');

    const checkInput = root.querySelector(
      'input[placeholder="添加一条 check，回车继续"]'
    ) as HTMLInputElement;
    expect(checkInput).toBeTruthy();
    typeInto(checkInput, '早起');
    buttonByText('添加', true)?.click();
    await wait(150);
    const checkValues = Array.from(root.querySelectorAll('input')).map(
      (el) => (el as HTMLInputElement).value
    );
    expect(checkValues).toContain('早起');

    buttonByText('创建 check 集', true)?.click();
    await wait(300);

    // 保存后回到今日，出现新 check
    expect(tab(root, '今日')).toBeTruthy();
    const todayText = root.textContent ?? '';
    expect(todayText).toContain('早晨流程');
    expect(todayText).toContain('0/1 完成');

    const checkRow = Array.from(root.querySelectorAll('[role="checkbox"]')).find((el) =>
      (el.textContent ?? '').includes('早起')
    ) as HTMLElement;
    expect(checkRow).toBeTruthy();
    checkRow.click();
    await wait(200);
    expect(root.textContent ?? '').toContain('1/1 完成');
    expect(root.textContent ?? '').toContain('已完成');

    // 日历：今天能看到这条 check
    tab(root, '日历')?.click();
    await wait(250);
    const calendarText = root.textContent ?? '';
    expect(calendarText).toContain('早起');
    expect(calendarText).toContain('1/1 条完成');
  });

  test('新建统计并记录今天数值，不进入今日 check', async () => {
    const root = mountShell();
    await wait(300);

    tab(root, '统计')?.click();
    await wait(200);
    buttonByText('＋ 新建统计')?.click();
    await wait(200);

    buttonByText('💧 饮水')?.click();
    await wait(120);
    buttonByText('创建统计', true)?.click();
    await wait(300);

    const text = root.textContent ?? '';
    expect(text).toContain('饮水');
    expect(text).toContain('每日达到型');

    const card = buttons().find((el) => {
      const content = el.textContent ?? '';
      return content.includes('饮水') && content.includes('每日达到型');
    });
    expect(card).toBeTruthy();
    card?.click();
    await wait(250);
    const input = document.querySelector('input[placeholder="0"]') as HTMLInputElement | null;
    expect(input).toBeTruthy();
    if (input) {
      typeInto(input, '1500');
    }
    buttonByText('保存今天的记录', true)?.click();
    await wait(300);

    expect(root.textContent ?? '').toContain('还差 500 ml');

    // 统计不进入今日
    tab(root, '今日')?.click();
    await wait(250);
    const todayText = root.textContent ?? '';
    expect(todayText).toContain('今日');
    expect(todayText).not.toContain('饮水');
  });
});

