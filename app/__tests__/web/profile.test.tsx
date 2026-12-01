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
  AppRegistry.registerComponent('Shell', () => Shell);
  AppRegistry.runApplication('Shell', { rootTag: root });
  return root;
}

async function wait(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function buttonByText(text: string, exact = false): HTMLElement | undefined {
  return (Array.from(document.body.querySelectorAll('[role="button"]')) as HTMLElement[]).find(
    (el) => {
      const content = el.textContent ?? '';
      return exact ? content === text : content.includes(text);
    }
  );
}

test('我的 → 去完善 → 选择出生日期后回填并显示年龄', async () => {
  const root = mountShell();
  await wait(250);

  buttonByText('我的')?.click();
  await wait(200);
  expect(root.textContent ?? '').toContain('身体档案');

  buttonByText('去完善', true)?.click();
  await wait(200);

  const field = document.querySelector('[aria-label="选择出生日期"]') as HTMLElement | null;
  expect(field).toBeTruthy();
  field?.click();
  await wait(200);
  expect(document.body.textContent ?? '').toContain('回到本月');

  const day1 = (Array.from(document.body.querySelectorAll('[role="button"]')) as HTMLElement[]).find(
    (el) => (el.textContent ?? '') === '1'
  );
  expect(day1).toBeTruthy();
  day1?.click();
  await wait(200);

  const filled = document.querySelector('[aria-label$="-01"]');
  expect(filled).toBeTruthy();
  expect(document.body.textContent ?? '').toContain('岁');
});
