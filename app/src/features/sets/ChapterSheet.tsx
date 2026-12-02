import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { ITEM_SLOTS, type ItemSlot } from '../../model/item';
import { DateField } from '../../ui/DateField';
import { AppButton, Segmented, Sheet, UIText } from '../../ui/primitives';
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

function shiftDay(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export interface ChapterDraft {
  chapters: number;
  suffix: string;
  unit: string;
  titles: string[];
  /** 与 titles 对齐；空字符串表示不安排 */
  scheduleDays: string[];
  slot: ItemSlot;
}

export function ChapterSheet({
  visible,
  today,
  onClose,
  onGenerate
}: {
  visible: boolean;
  today: string;
  onClose: () => void;
  onGenerate: (draft: ChapterDraft) => void;
}): React.JSX.Element {
  const [chapters, setChapters] = useState('12');
  const [suffix, setSuffix] = useState('笔记 例题 错题');
  const [prefix, setPrefix] = useState('完成第');
  const [unit, setUnit] = useState('章');
  const [startDay, setStartDay] = useState(today);
  const [slot, setSlot] = useState<ItemSlot>('anytime');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) {
      return;
    }
    setChapters('12');
    setSuffix('笔记 例题 错题');
    setPrefix('完成第');
    setUnit('章');
    setStartDay(today);
    setSlot('anytime');
    setError('');
  }, [visible, today]);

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
    const scheduleDays: string[] = [];
    for (let chapter = 1; chapter <= chapterCount; chapter += 1) {
      const day = startDay ? shiftDay(startDay, chapter - 1) : '';
      for (const item of suffixes) {
        titles.push(`${prefix}${chapter}${unit}·${item}`);
        scheduleDays.push(day);
      }
    }
    onGenerate({
      chapters: chapterCount,
      suffix: suffixes.join(' / '),
      unit,
      titles,
      scheduleDays,
      slot
    });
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
      <View style={styles.field}>
        <FieldLabel label="开始日期" hint="第1章安排到这一天，之后每天一章" />
        <DateField
          value={startDay}
          onChange={setStartDay}
          accent={palette.brand}
          placeholder="选择开始日期"
        />
      </View>
      <View style={styles.field}>
        <FieldLabel label="安排时段" hint="每章条目共用" />
        <Segmented
          options={ITEM_SLOTS}
          value={slot}
          onChange={setSlot}
          accent={palette.brand}
          compact
        />
      </View>
      {preview ? (
        <UIText variant="caption" tone="faint" style={{ marginBottom: 8 }}>
          预览：{preview} …… 共 {total} 条
          {startDay
            ? `；第1章 ${Number(startDay.slice(5, 7))}月${Number(startDay.slice(8))}日，之后每天一章`
            : '；未安排日期，生成后需在清单或日历里安排'}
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
