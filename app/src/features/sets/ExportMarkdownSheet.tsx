import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Share, StyleSheet, TextInput, View } from 'react-native';
import type { Item } from '../../model/item';
import { checklistToMarkdown, markdownFileName } from '../../model/markdownList';
import { AppButton, Sheet, UIText } from '../../ui/primitives';
import { palette, radius } from '../../ui/theme';

export function ExportMarkdownSheet({
  visible,
  name,
  items,
  onClose
}: {
  visible: boolean;
  name: string;
  items: readonly Item[];
  onClose: () => void;
}): React.JSX.Element {
  const [status, setStatus] = useState('');
  const markdown = useMemo(
    () => checklistToMarkdown({ name, items }),
    [name, items]
  );

  useEffect(() => {
    if (visible) {
      setStatus('');
    }
  }, [visible]);

  const download = (): void => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = markdownFileName(name);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setStatus('已下载 .md 文件');
      return;
    }
    void Share.share({ title: markdownFileName(name), message: markdown })
      .then(() => setStatus('已打开系统分享'))
      .catch(() => setStatus('分享失败，可手动选择文本复制'));
  };

  const copy = (): void => {
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard
          .writeText(markdown)
          .then(() => setStatus('已复制到剪贴板'))
          .catch(() => setStatus('复制失败，请手动选择文本'));
      } else {
        setStatus('浏览器不支持自动复制，请手动选择文本');
      }
      return;
    }
    void Share.share({ title: markdownFileName(name), message: markdown })
      .then(() => setStatus('已打开系统分享'))
      .catch(() => setStatus('分享失败，可手动选择文本复制'));
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="导出 Markdown"
      footer={
        <AppButton
          label={Platform.OS === 'web' ? '下载 .md 文件' : '分享 Markdown'}
          fullWidth
          onPress={download}
        />
      }
    >
      <UIText variant="caption" tone="muted" style={styles.intro}>
        {name} · {items.length} 条条目。导出会保留分组与完成状态；分类、计划日不会写入 Markdown。
      </UIText>
      <TextInput
        value={markdown}
        editable={false}
        multiline
        style={styles.preview}
      />
      <View style={styles.actions}>
        <AppButton
          label={Platform.OS === 'web' ? '复制 Markdown' : '分享 / 复制'}
          variant="secondary"
          size="sm"
          onPress={copy}
          style={{ flex: 1 }}
        />
        <AppButton
          label="关闭"
          variant="ghost"
          size="sm"
          onPress={onClose}
          style={{ flex: 1 }}
        />
      </View>
      {status ? (
        <UIText variant="caption" color={palette.success} style={{ marginTop: 8 }}>
          {status}
        </UIText>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: 10, lineHeight: 18 },
  preview: {
    minHeight: 240,
    maxHeight: 320,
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
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 }
});
