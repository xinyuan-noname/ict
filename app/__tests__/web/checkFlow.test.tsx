/**
 * @jest-environment jsdom
 */
import React from 'react';
import { AppRegistry } from 'react-native';
import { CheckStore } from '../../src/check/checkStore';
import { CheckShell } from '../../src/screens/CheckShell';
import type { CheckApi } from '../../src/api/checkApi';

function mountShell(): HTMLElement {
  localStorage.clear();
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

function lastButtonByText(text: string, exact = false): HTMLElement | undefined {
  const matches = buttons().filter((el) => {
    const content = el.textContent ?? '';
    return exact ? content === text : content.includes(text);
  });
  return matches[matches.length - 1];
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
    input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('条目 / 清单 / 统计 闭环', () => {
  test('新建条目、勾选完成、在日历可见、可删除', async () => {
    const root = mountShell();
    await wait(300);

    buttonByText('＋ 新建条目')?.click();
    await wait(250);
    const titleInput = document.querySelector(
      'input[placeholder="如：完成第一章·笔记"]'
    ) as HTMLInputElement | null;
    expect(titleInput).toBeTruthy();
    if (titleInput) {
      typeInto(titleInput, '读完第一章');
    }
    lastButtonByText('📚 学习')?.click();
    await wait(80);
    buttonByText('添加条目', true)?.click();
    await wait(300);

    expect(root.textContent ?? '').toContain('读完第一章');
    expect(root.textContent ?? '').toContain('全部 1');

    const check = document.querySelector('[aria-label="完成 读完第一章"]') as HTMLElement | null;
    expect(check).toBeTruthy();
    check?.click();
    await wait(250);
    expect(root.textContent ?? '').toContain('✓ 完成');

    tab(root, '日历')?.click();
    await wait(300);
    const calendarText = root.textContent ?? '';
    expect(calendarText).toContain('这天完成');
    expect(calendarText).toContain('读完第一章');

    tab(root, '条目')?.click();
    await wait(250);
    (document.querySelector('[aria-label="编辑条目 读完第一章"]') as HTMLElement | null)?.click();
    await wait(250);
    buttonByText('删除这条目', true)?.click();
    await wait(300);
    expect(root.textContent ?? '').toContain('还没有条目');
  });

  test('类别筛选支持多选并取并集', async () => {
    const root = mountShell();
    await wait(300);

    buttonByText('＋ 新建条目')?.click();
    await wait(200);
    const firstInput = document.querySelector(
      'input[placeholder="如：完成第一章·笔记"]'
    ) as HTMLInputElement | null;
    if (firstInput) {
      typeInto(firstInput, '学习条目');
    }
    lastButtonByText('📚 学习')?.click();
    await wait(100);
    buttonByText('添加条目', true)?.click();
    await wait(300);

    buttonByText('＋ 新建条目')?.click();
    await wait(200);
    const secondInput = document.querySelector(
      'input[placeholder="如：完成第一章·笔记"]'
    ) as HTMLInputElement | null;
    if (secondInput) {
      typeInto(secondInput, '工作条目');
    }
    lastButtonByText('💼 工作')?.click();
    await wait(100);
    buttonByText('添加条目', true)?.click();
    await wait(300);

    buttonByText('📚 学习')?.click();
    await wait(150);
    buttonByText('💼 工作')?.click();
    await wait(200);
    expect(root.textContent ?? '').toContain('学习条目');
    expect(root.textContent ?? '').toContain('工作条目');

    buttonByText('📚 学习')?.click();
    await wait(200);
    expect(root.textContent ?? '').not.toContain('学习条目');
    expect(root.textContent ?? '').toContain('工作条目');
  });

  test('新建清单并按章节批量生成条目', async () => {
    const root = mountShell();
    await wait(300);

    tab(root, '清单')?.click();
    await wait(250);
    buttonByText('＋ 新建')?.click();
    await wait(250);
    const nameInput = document.querySelector(
      'input[placeholder="如：专业课 12 章复习"]'
    ) as HTMLInputElement | null;
    expect(nameInput).toBeTruthy();
    if (nameInput) {
      typeInto(nameInput, '专业课 12 章复习');
    }
    buttonByText('创建清单', true)?.click();
    await wait(300);

    expect(root.textContent ?? '').toContain('专业课 12 章复习');
    expect(root.textContent ?? '').toContain('0 条条目');

    buttonByText('按章节批量生成')?.click();
    await wait(250);
    expect(document.body.textContent ?? '').toContain('生成 36 条条目');
    buttonByText('生成 36 条条目', true)?.click();
    await wait(350);

    const text = root.textContent ?? '';
    expect(text).toContain('36 条条目');
    expect(text).toContain('完成第1章·笔记');
    expect(text).toContain('完成第12章·错题');

    // 批量生成会按天安排：条目页只显示今天这一章。
    tab(root, '条目')?.click();
    await wait(250);
    const todayText = root.textContent ?? '';
    expect(todayText).toContain('完成第1章·笔记');
    expect(todayText).toContain('安排');
    expect(todayText).not.toContain('完成第2章·笔记');
    tab(root, '清单')?.click();
    await wait(250);
    buttonByText('专业课 12 章复习')?.click();
    await wait(250);

    // 删除清单时，里面的条目一并删除。
    buttonByText('删除这个清单', true)?.click();
    await wait(350);
    expect(root.textContent ?? '').toContain('还没有清单');
    expect(root.textContent ?? '').not.toContain('完成第1章·笔记');

    tab(root, '条目')?.click();
    await wait(250);
    expect(root.textContent ?? '').toContain('还没有条目');
  });

  test('日历可以把清单条目安排到某天某个时段', async () => {
    const root = mountShell();
    await wait(300);
    tab(root, '清单')?.click();
    await wait(250);
    buttonByText('＋ 新建')?.click();
    await wait(250);
    const nameInput = document.querySelector(
      'input[placeholder="如：专业课 12 章复习"]'
    ) as HTMLInputElement | null;
    if (nameInput) {
      typeInto(nameInput, '安排测试清单');
    }
    buttonByText('创建清单', true)?.click();
    await wait(300);
    buttonByText('按章节批量生成')?.click();
    await wait(250);
    buttonByText('生成 36 条条目', true)?.click();
    await wait(400);

    tab(root, '日历')?.click();
    await wait(300);
    buttonByText('＋ 安排')?.click();
    await wait(300);
    expect(document.body.textContent ?? '').toContain('安排到');

    const target = document.querySelector(
      '[aria-label="安排 完成第2章·笔记"]'
    ) as HTMLElement | null;
    expect(target).toBeTruthy();
    target?.click();
    await wait(150);
    buttonByText('下午', true)?.click();
    await wait(100);
    expect(document.body.textContent ?? '').toContain('保存安排（1 条）');
    buttonByText('保存安排（1 条）', true)?.click();
    await wait(400);

    const calendarText = root.textContent ?? '';
    expect(calendarText).toContain('下午');
    expect(calendarText).toContain('完成第2章·笔记');

    tab(root, '条目')?.click();
    await wait(250);
    expect(root.textContent ?? '').toContain('完成第2章·笔记');
  });

  test('统计目标与数值记录，条目页不再显示统计提醒', async () => {
    const root = mountShell();
    await wait(300);
    tab(root, '统计')?.click();
    await wait(250);

    buttonByText('💧 饮水')?.click();
    await wait(250);
    const goalButtons = buttons().filter((el) => (el.textContent ?? '') === '＋ 目标');
    expect(goalButtons.length).toBe(1);
    goalButtons[0]?.click();
    await wait(250);

    const targetInput = document.querySelector(
      'input[placeholder="目标值"]'
    ) as HTMLInputElement | null;
    expect(targetInput).toBeTruthy();
    if (targetInput) {
      typeInto(targetInput, '2000');
    }
    buttonByText('保存目标', true)?.click();
    await wait(300);

    expect(root.textContent ?? '').toContain('每天 2000 ml');
    expect(root.textContent ?? '').toContain('本周期还没记录');

    buttonByText('记录', true)?.click();
    await wait(300);
    expect(document.body.textContent ?? '').toContain('记录 · 饮水');

    const valueInput = document.querySelector('input[placeholder="0"]') as HTMLInputElement | null;
    expect(valueInput).toBeTruthy();
    if (valueInput) {
      typeInto(valueInput, '1500');
    }
    buttonByText('保存今天的记录', true)?.click();
    await wait(300);

    expect(root.textContent ?? '').toContain('1500 / 2000');
    expect(root.textContent ?? '').toContain('还差 500 ml');

    tab(root, '条目')?.click();
    await wait(250);
    expect(root.textContent ?? '').not.toContain('统计提醒');
    expect(root.textContent ?? '').not.toContain('饮水 · 今日 2000 ml');
  });

  test('导入 Markdown 清单并导出 Markdown', async () => {
    const root = mountShell();
    await wait(300);
    tab(root, '清单')?.click();
    await wait(250);

    buttonByText('导入 Markdown')?.click();
    await wait(300);
    const textarea = document.querySelector(
      'textarea[placeholder^="# 英语清单"]'
    ) as HTMLTextAreaElement | null;
    expect(textarea).toBeTruthy();
    if (textarea) {
      typeInto(
        textarea,
        [
          '# 英语清单',
          '',
          '## 百词斩',
          '- [x] 英语新生',
          '- [ ] 单词大师',
          '> 10.15',
          '### VOA',
          '- [ ] 累计一章',
          '- [ ] 累计五章'
        ].join('\n')
      );
    }
    await wait(200);
    expect(document.body.textContent ?? '').toContain('识别到 4 条条目');

    buttonByText('导入 4 条条目', true)?.click();
    await wait(400);

    const text = root.textContent ?? '';
    expect(text).toContain('英语清单');
    expect(text).toContain('4 条条目');
    expect(text).toContain('百词斩');
    expect(text).toContain('英语新生');

    buttonByText('导出 Markdown')?.click();
    await wait(300);
    const preview = document.querySelector('textarea') as HTMLTextAreaElement | null;
    expect(preview).toBeTruthy();
    const markdown = preview?.value ?? '';
    expect(markdown).toContain('# 英语清单');
    expect(markdown).toContain('## 百词斩');
    expect(markdown).toContain('### VOA');
    expect(markdown).toContain('- [x] 英语新生');
    expect(markdown).toContain('- [ ] 单词大师');
    expect(markdown).toContain('  > 10.15');
  });

  test('游客点 AI 生成清单会提示登录', async () => {
    const root = mountShell();
    await wait(300);
    tab(root, '清单')?.click();
    await wait(250);
    buttonByText('✨ AI 帮我拆分')?.click();
    await wait(300);

    expect(root.textContent ?? '').toContain('AI 生成需要登录');
    expect(root.textContent ?? '').toContain('游客也可以手动创建');
  });
});
