import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import type { ItemCategory } from '../../model/item';
import {
  parseMarkdownList,
  type ParsedMarkdownItem
} from '../../model/markdownList';
import { AppButton, Sheet, Surface, UIText } from '../../ui/primitives';
import { palette, radius } from '../../ui/theme';
import { CategoryMultiPicker, FieldLabel } from '../items/itemUi';

export interface ImportMarkdownInput {
  name: string;
  items: ParsedMarkdownItem[];
  categoryIds: string[];
}

export function ImportMarkdownSheet({
  visible,
  categories,
  onClose,
  onImport,
  onAiCreate
}: {
  visible: boolean;
  categories: readonly ItemCategory[];
  onClose: () => void;
  onImport: (input: ImportMarkdownInput) => void;
  onAiCreate: () => void;
}): React.JSX.Element {
  const [markdown, setMarkdown] = useState('');
  const [fileName, setFileName] = useState('');
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) {
      return;
    }
    setMarkdown('');
    setFileName('');
    setName('');
    setNameTouched(false);
    setCategoryIds([]);
    setError('');
  }, [visible]);

  const parsed = useMemo(
    () => parseMarkdownList(markdown, fileName.replace(/\.md$/i, '')),
    [markdown, fileName]
  );
  const displayName = nameTouched ? name : parsed.name;

  const pickFile = (): void => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      setError('当前平台不支持选择文件，请直接粘贴 Markdown 内容。');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.md,.markdown,text/markdown,text/plain';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        return;
      }
      setFileName(file.name);
      setNameTouched(false);
      void file
        .text()
        .then((text) => {
          setMarkdown(text);
          setError('');
        })
        .catch(() => setError('读取文件失败，请改用手动粘贴。'));
    };
    input.click();
  };

  const submit = (): void => {
    if (parsed.items.length === 0) {
      setError('还没有识别到条目，检查是否使用了 - [ ] 列表');
      return;
    }
    const finalName = displayName.trim();
    if (!finalName) {
      setError('先给清单起个名字');
      return;
    }
    onImport({ name: finalName, items: parsed.items, categoryIds });
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="导入 Markdown"
      footer={
        <AppButton
          label={
            parsed.items.length > 0
              ? `导入 ${parsed.items.length} 条条目`
              : '导入条目'
          }
          fullWidth
          disabled={parsed.items.length === 0}
          onPress={submit}
        />
      }
    >
      <UIText variant="caption" tone="muted" style={styles.intro}>
        {'支持 `# 清单名`、`## 分组`、`- [ ] 条目`、`- [x] 已完成`；条目后的 `> 备注` 会一起导入。'}
        {'\n'}导入的 `[x]` 会记为今天完成。
      </UIText>

      {Platform.OS === 'web' ? (
        <Pressable
          accessibilityRole="button"
          onPress={pickFile}
          style={({ pressed }) => [styles.fileButton, pressed && { opacity: 0.7 }]}
        >
          <UIText variant="caption" color={palette.brand} style={{ fontWeight: '700' }}>
            📄 选择 .md 文件
          </UIText>
          {fileName ? (
            <UIText variant="caption" tone="muted" numberOfLines={1}>
              {fileName}
            </UIText>
          ) : null}
        </Pressable>
      ) : (
        <UIText variant="caption" tone="faint" style={{ marginBottom: 8 }}>
          手机端请直接粘贴 Markdown 内容；Web 版可选择 .md 文件。
        </UIText>
      )}

      <TextInput
        value={markdown}
        onChangeText={(next) => {
          setMarkdown(next);
          setError('');
        }}
        placeholder={'# 英语清单\n\n## 百词斩\n- [ ] 英语新生\n- [x] 单词大师'}
        placeholderTextColor={palette.faint}
        multiline
        style={styles.markdownInput}
      />

      <Surface tone="soft" style={styles.preview}>
        <UIText variant="small" tone={parsed.items.length > 0 ? 'ink' : 'muted'}>
          {parsed.items.length > 0
            ? `识别到 ${parsed.items.length} 条条目 · ${parsed.sectionCount} 个分组`
            : '粘贴 Markdown 后自动识别条目'}
        </UIText>
        {parsed.sectionCount > 0 ? (
          <UIText variant="caption" tone="faint" style={{ marginTop: 3 }}>
            分组会在清单详情里显示，并随导出保留。
          </UIText>
        ) : null}
      </Surface>

      <View style={styles.field}>
        <FieldLabel label="清单名称" hint="来自 # 标题，可修改" />
        <TextInput
          value={displayName}
          onChangeText={(next) => {
            setName(next);
            setNameTouched(true);
            setError('');
          }}
          placeholder="如：28 考研 + 六级清单"
          placeholderTextColor={palette.faint}
          style={styles.input}
        />
      </View>

      <View style={styles.field}>
        <FieldLabel label="给导入的条目加类别" hint="可多选，可留空" />
        <CategoryMultiPicker
          categories={categories}
          value={categoryIds}
          onChange={setCategoryIds}
        />
      </View>

      {error ? (
        <UIText variant="caption" color={palette.danger} style={{ marginBottom: 8 }}>
          {error}
        </UIText>
      ) : null}

      <AppButton
        label="✨ 让 AI 生成清单"
        variant="ghost"
        fullWidth
        onPress={onAiCreate}
        style={{ marginTop: 4 }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: 10, lineHeight: 18 },
  fileButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10
  },
  markdownInput: {
    minHeight: 150,
    maxHeight: 220,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 12,
    lineHeight: 18,
    color: palette.ink,
    textAlignVertical: 'top'
  },
  preview: { marginTop: 10, marginBottom: 14, paddingVertical: 10 },
  field: { marginBottom: 14 },
  input: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink
  }
});
