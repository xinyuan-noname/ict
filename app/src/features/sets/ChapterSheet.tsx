import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppButton, Sheet, UIText } from '../../ui/primitives';
import { palette, radius } from '../../ui/theme';
import { FieldLabel } from '../items/itemUi';

const MAX_CHAPTERS = 100;
const MAX_SUFFIXES = 6;

function parseSuffixes(value: string): string[] {
  return value
    .split(/[\s,，、/]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, MAX_SUFFIXES);
}

export interface ChapterDraft {
  chapters: number;
  suffix: string;
  unit: string;
  titles: string[];
}

export function ChapterSheet({
  visible,
  onClose,
  onGenerate
}: {
  visible: boolean;
  onClose: () => void;
  onGenerate: (draft: ChapterDraft) => void;
}): React.JSX.Element {
  const [chapters, setChapters] = useState('12');
  const [suffix, setSuffix] = useState('笔记 例题 错题');
  const [prefix, setPrefix] = useState('完成第');
  const [unit, setUnit] = useState('章');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) {
      return;
    }
    setChapters('12');
    setSuffix('笔记 例题 错题');
    setPrefix('完成第');
    setUnit('章');
    setError('');
  }, [visible]);

  const chapterCount = useMemo(() => {
    const value = Number.parseInt(chapters, 10);
    return Number.isFinite(value) ? Math.min(MAX_CHAPTERS, Math.max(1, value)) : 0;
  }, [chapters]);
  const suffixes = useMemo(() => parseSuffixes(suffix), [suffix]);
  const total = chapterCount * suffixes.length;
  const preview =
    chapterCount > 0 && suffixes.length > 0
      ? `${prefix}${1}${unit}·${suffixes[0]}`
      : '';

  const generate = (): void => {
    if (chapterCount <= 0) {
      setError('章节数需要大于 0');
      return;
    }
    if (suffixes.length === 0) {
      setError('每章至少写一个条目，例如：笔记 例题 错题');
      return;
    }
    const titles: string[] = [];
    for (let chapter = 1; chapter <= chapterCount; chapter += 1) {
      for (const item of suffixes) {
        titles.push(`${prefix}${chapter}${unit}·${item}`);
      }
    }
    onGenerate({ chapters: chapterCount, suffix: suffixes.join(' / '), unit, titles });
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="按章节批量生成条目"
      footer={
        <AppButton
          label={total > 0 ? `生成 ${total} 条条目` : '生成条目'}
          fullWidth
          onPress={generate}
        />
      }
    >
      <UIText variant="caption" tone="muted" style={styles.intro}>
        例如 12 章 × 3 个动作，会生成「完成第1章·笔记」「完成第1章·例题」……
      </UIText>
      <View style={styles.twoColumn}>
        <View style={{ flex: 1 }}>
          <FieldLabel label="章节数" hint={`1–${MAX_CHAPTERS}`} />
          <TextInput
            value={chapters}
            onChangeText={(next) => {
              setChapters(next);
              setError('');
            }}
            keyboardType="number-pad"
            placeholder="12"
            placeholderTextColor={palette.faint}
            style={styles.input}
          />
        </View>
        <View style={{ flex: 1 }}>
          <FieldLabel label="单位" hint="章 / 节 / 周" />
          <TextInput
            value={unit}
            onChangeText={setUnit}
            maxLength={2}
            placeholder="章"
            placeholderTextColor={palette.faint}
            style={styles.input}
          />
        </View>
      </View>
      <View style={styles.field}>
        <FieldLabel label="前缀" hint="可选" />
        <TextInput
          value={prefix}
          onChangeText={setPrefix}
          maxLength={12}
          placeholder="完成第"
          placeholderTextColor={palette.faint}
          style={styles.input}
        />
      </View>
      <View style={styles.field}>
        <FieldLabel label="每章条目" hint="空格或逗号分隔，最多 6 个" />
        <TextInput
          value={suffix}
          onChangeText={(next) => {
            setSuffix(next);
            setError('');
          }}
          placeholder="笔记 例题 错题"
          placeholderTextColor={palette.faint}
          style={styles.input}
        />
      </View>
      {preview ? (
        <UIText variant="caption" tone="faint" style={{ marginBottom: 8 }}>
          预览：{preview} …… 共 {total} 条
        </UIText>
      ) : null}
      {error ? (
        <UIText variant="small" color={palette.danger}>
          {error}
        </UIText>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: 14, lineHeight: 18 },
  field: { marginTop: 16 },
  twoColumn: { flexDirection: 'row', gap: 10 },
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
