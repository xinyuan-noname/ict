// Markdown 清单导入 / 导出。
//
// 约定：
//   # 标题        → 清单名
//   ## / ### 标题 → 条目分组（导入时保留，导出时还原）
//   - [ ] / - [x] → 条目（x 表示已完成）
//   > 备注        → 紧跟在条目后的引用会作为备注
//
// 导出会保留分组与完成状态；分类、计划日、完成日不写入 Markdown，避免文档变脏。

import { groupItemsBySection, ITEM_TITLE_MAX, type Item } from './item';

export interface ParsedMarkdownItem {
  title: string;
  done: boolean;
  sectionPath: string[];
  note?: string;
}

export interface ParsedMarkdownList {
  name: string;
  items: ParsedMarkdownItem[];
  sectionCount: number;
}

export const MARKDOWN_MAX_ITEMS = 500;

function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** 中文输入法常把 # * - [ ] > 打成全角；只替换 Markdown 语法字符，保留中文括号与标题。 */
export function normalizeMarkdownPunctuation(markdown: string): string {
  const map: Record<string, string> = {
    '＃': '#',
    '＊': '*',
    '＋': '+',
    '－': '-',
    '［': '[',
    '］': ']',
    '【': '[',
    '】': ']',
    '＞': '>',
    'ｘ': 'x',
    'Ｘ': 'X',
    '　': ' '
  };
  return String(markdown ?? '').replace(
    /[＃＊＋－［］【】＞ｘＸ　]/g,
    (char) => map[char] ?? char
  );
}

export function parseMarkdownList(
  markdown: string,
  fallbackName = ''
): ParsedMarkdownList {
  const lines = normalizeMarkdownPunctuation(markdown)
    .replace(/\r\n?/g, '\n')
    .split('\n');
  let name = '';
  let headings: string[] = [];
  let lastItem: ParsedMarkdownItem | null = null;
  let inCode = false;
  const items: ParsedMarkdownItem[] = [];

  for (const rawLine of lines) {
    const line = rawLine.replace(/\t/g, '  ');
    const trimmed = line.trim();
    if (!trimmed) {
      lastItem = null;
      continue;
    }
    if (/^```/.test(trimmed)) {
      inCode = !inCode;
      lastItem = null;
      continue;
    }
    if (inCode) {
      continue;
    }

    const heading = /^(#(?:\s*#){0,5})\s*(.*)$/.exec(trimmed);
    if (heading) {
      const hashes = (heading[1] ?? '').match(/#/g) ?? [];
      const level = hashes.length;
      const text = oneLine(heading[2] ?? '');
      if (level === 1) {
        if (!name) {
          name = text;
        }
        headings = [];
      } else {
        const depth = level - 1; // H2 → 1
        headings = [...headings.slice(0, depth - 1), text];
      }
      lastItem = null;
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(trimmed);
    if (quote) {
      const note = oneLine(quote[1] ?? '');
      if (lastItem && note) {
        lastItem.note = lastItem.note
          ? `${lastItem.note} · ${note}`.slice(0, 120)
          : note.slice(0, 120);
      }
      continue;
    }

    const bullet = /^(?:[-*+]|\d+[.)])\s+(.*)$/.exec(trimmed);
    if (bullet) {
      let content = (bullet[1] ?? '').trim();
      let done = false;
      const box = /^\[\s*([ xX])\s*\]\s*(.*)$/.exec(content);
      if (box) {
        done = (box[1] ?? '').toLowerCase() === 'x';
        content = (box[2] ?? '').trim();
      }
      if (!content) {
        lastItem = null;
        continue;
      }
      if (items.length >= MARKDOWN_MAX_ITEMS) {
        break;
      }
      const item: ParsedMarkdownItem = {
        title: content.slice(0, ITEM_TITLE_MAX),
        done,
        sectionPath: headings.map(oneLine).filter(Boolean).slice(0, 4)
      };
      items.push(item);
      lastItem = item;
      continue;
    }

    lastItem = null;
  }

  const sectionKeys = new Set(items.map((item) => item.sectionPath.join('\u0001')));
  sectionKeys.delete('');
  return {
    name: name || fallbackName.trim() || '导入的清单',
    items,
    sectionCount: sectionKeys.size
  };
}

export interface MarkdownExportInput {
  name: string;
  items: readonly Item[];
}

export function checklistToMarkdown(input: MarkdownExportInput): string {
  const name = oneLine(input.name) || '未命名清单';
  const lines: string[] = [`# ${name}`, '', '> 由 checkism 导出', ''];
  const groups = groupItemsBySection(input.items);
  const unsectioned = groups.find((group) => group.path.length === 0);
  const sectioned = groups.filter((group) => group.path.length > 0);

  const pushItem = (item: Item): void => {
    lines.push(`- [${item.doneDay ? 'x' : ' '}] ${oneLine(item.title)}`);
    if (item.note) {
      lines.push(`  > ${oneLine(item.note)}`);
    }
  };

  if (unsectioned) {
    for (const item of unsectioned.items) {
      pushItem(item);
    }
    lines.push('');
  }

  let previousPath: string[] = [];
  for (const group of sectioned) {
    const path = group.path;
    let common = 0;
    while (
      common < path.length &&
      common < previousPath.length &&
      path[common] === previousPath[common]
    ) {
      common += 1;
    }
    for (let depth = common; depth < path.length; depth += 1) {
      const hashes = '#'.repeat(depth + 2);
      lines.push(`${hashes} ${oneLine(path[depth] ?? '')}`, '');
    }
    for (const item of group.items) {
      pushItem(item);
    }
    lines.push('');
    previousPath = path;
  }

  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return `${lines.join('\n')}\n`;
}

export function markdownFileName(name: string): string {
  const cleaned = oneLine(name)
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .slice(0, 60);
  return `${cleaned || 'checkism-清单'}.md`;
}
