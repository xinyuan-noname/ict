import {
  checklistToMarkdown,
  markdownFileName,
  parseMarkdownList
} from '../src/model/markdownList';
import { createItem } from '../src/model/item';

const sample = `# 📚 英语清单

## 百词斩（看）
- [x] 🔓 英语新生 —— 学习词汇达到500
> 10.15
- [ ] 🏅 单词大师 —— 学习词汇达到5000

## 听力
### VOA
> 10.11
- [ ] 累计一章
- [X] 累计五章

### 六级
- 做完一篇六级听力
1. 精听一篇

\`\`\`text
- [ ] 代码块里的内容不算
\`\`\`
`;

describe('Markdown 清单解析', () => {
  test('H1 作为清单名，H2/H3 作为分组，复选框作为完成状态', () => {
    const parsed = parseMarkdownList(sample);
    expect(parsed.name).toBe('📚 英语清单');
    expect(parsed.items.map((item) => item.title)).toEqual([
      '🔓 英语新生 —— 学习词汇达到500',
      '🏅 单词大师 —— 学习词汇达到5000',
      '累计一章',
      '累计五章',
      '做完一篇六级听力',
      '精听一篇'
    ]);
    expect(parsed.items.map((item) => item.done)).toEqual([
      true,
      false,
      false,
      true,
      false,
      false
    ]);
    expect(parsed.items[0]?.sectionPath).toEqual(['百词斩（看）']);
    expect(parsed.items[2]?.sectionPath).toEqual(['听力', 'VOA']);
    expect(parsed.items[4]?.sectionPath).toEqual(['听力', '六级']);
    expect(parsed.sectionCount).toBe(3);
  });

  test('紧跟条目的引用作为备注，标题下的引用忽略', () => {
    const parsed = parseMarkdownList(sample);
    expect(parsed.items[0]?.note).toBe('10.15');
    expect(parsed.items[2]?.note).toBeUndefined();
  });

  test('代码块内容不导入；空内容回落默认名称', () => {
    const parsed = parseMarkdownList('```\n- [ ] 不应出现\n```\n');
    expect(parsed.items).toEqual([]);
    expect(parsed.name).toBe('导入的清单');
    expect(parseMarkdownList('- [ ] 一条', '我的清单').name).toBe('我的清单');
  });

  test('普通列表与数字列表也会作为条目', () => {
    const parsed = parseMarkdownList('- 第一条\n* 第二条\n1. 第三条\n2) 第四条');
    expect(parsed.items.map((item) => item.title)).toEqual([
      '第一条',
      '第二条',
      '第三条',
      '第四条'
    ]);
    expect(parsed.items.every((item) => item.done === false)).toBe(true);
  });

  test('中文输入法的全角标点也能识别', () => {
    const parsed = parseMarkdownList(
      '＃ 清单\n＃ ＃ 分组\n＊ 【x】 已完成\n＊ ［　］ 未完成\n＞ 备注'
    );
    expect(parsed.name).toBe('清单');
    expect(parsed.items.map((item) => item.title)).toEqual(['已完成', '未完成']);
    expect(parsed.items.map((item) => item.done)).toEqual([true, false]);
    expect(parsed.items[0]?.sectionPath).toEqual(['分组']);
    expect(parsed.items[1]?.note).toBe('备注');
  });
});

describe('Markdown 清单导出', () => {
  const items = [
    createItem({
      title: '🔓 英语新生',
      sectionPath: ['百词斩（看）'],
      doneDay: '2026-12-02',
      note: '10.15'
    }),
    createItem({
      title: '🏅 单词大师',
      sectionPath: ['百词斩（看）']
    }),
    createItem({
      title: '累计一章',
      sectionPath: ['听力', 'VOA']
    }),
    createItem({
      title: '累计五章',
      sectionPath: ['听力', 'VOA'],
      doneDay: '2026-12-01'
    }),
    createItem({ title: '未分组条目' })
  ];

  test('按分组输出标题与复选框，未分组条目在最前', () => {
    const markdown = checklistToMarkdown({ name: '英语清单', items });
    expect(markdown.startsWith('# 英语清单')).toBe(true);
    expect(markdown).toContain('## 百词斩（看）');
    expect(markdown).toContain('### VOA');
    expect(markdown).toContain('- [x] 🔓 英语新生');
    expect(markdown).toContain('- [ ] 🏅 单词大师');
    expect(markdown).toContain('  > 10.15');
    expect(markdown.indexOf('未分组条目')).toBeLessThan(
      markdown.indexOf('## 百词斩（看）')
    );
  });

  test('导出后再导入能还原标题、完成状态、分组与备注', () => {
    const markdown = checklistToMarkdown({ name: '英语清单', items });
    const parsed = parseMarkdownList(markdown);
    expect(parsed.name).toBe('英语清单');
    expect(parsed.items.map((item) => item.title)).toEqual([
      '未分组条目',
      '🔓 英语新生',
      '🏅 单词大师',
      '累计一章',
      '累计五章'
    ]);
    expect(parsed.items[1]?.done).toBe(true);
    expect(parsed.items[1]?.sectionPath).toEqual(['百词斩（看）']);
    expect(parsed.items[1]?.note).toBe('10.15');
    expect(parsed.items[3]?.sectionPath).toEqual(['听力', 'VOA']);
    expect(parsed.items[4]?.done).toBe(true);
  });

  test('文件名会清理非法字符并补 .md', () => {
    expect(markdownFileName('专业课/12 章:复习')).toBe('专业课-12 章-复习.md');
    expect(markdownFileName('   ')).toBe('checkism-清单.md');
  });
});
