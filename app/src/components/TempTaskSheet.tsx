import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  TEMP_TARGET_PRESETS,
  TEMP_TASK_MAX_NOTE,
  TEMP_TASK_MAX_TARGET,
  TEMP_TASK_MAX_TITLE,
  clampTempTarget,
  type TempTask
} from '../model/tempTask';
import { AppButton, Sheet, UIText } from '../ui/primitives';
import { palette, radius, space } from '../ui/theme';

export interface TempTaskDraft {
  title: string;
  target: number;
  note: string;
}

export interface TempTaskSheetProps {
  visible: boolean;
  /** 传入条目为编辑，null 为新建 */
  task: TempTask | null;
  accent: string;
  onClose: () => void;
  onSubmit: (draft: TempTaskDraft) => void;
  onDelete?: (task: TempTask) => void;
}

// 新建 / 编辑临时项：名称 + 今天需要做几次 + 可选备注。
export function TempTaskSheet({
  visible,
  task,
  accent,
  onClose,
  onSubmit,
  onDelete
}: TempTaskSheetProps): React.JSX.Element {
  const editing = task !== null;
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState(1);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const titleRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!visible) {
      return;
    }
    setTitle(task?.title ?? '');
    setTarget(task?.target ?? 1);
    setNote(task?.note ?? '');
    setError('');
    setConfirmingDelete(false);
    // 等 Sheet 滑入后再聚焦，避免键盘把弹窗顶出屏幕。
    const timer = setTimeout(() => titleRef.current?.focus(), 280);
    return () => clearTimeout(timer);
  }, [visible, task]);

  const step = (delta: number): void => {
    setTarget((prev) => clampTempTarget(prev + delta));
  };

  const submit = (): void => {
    const nextTitle = title.trim();
    if (!nextTitle) {
      setError('先写清楚今天要做的这件事');
      return;
    }
    onSubmit({
      title: nextTitle.slice(0, TEMP_TASK_MAX_TITLE),
      target: clampTempTarget(target),
      note: note.trim().slice(0, TEMP_TASK_MAX_NOTE)
    });
  };

  const decreaseDisabled = target <= 1;
  const increaseDisabled = target >= TEMP_TASK_MAX_TARGET;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={editing ? '编辑临时项' : '新建临时项'}
      footer={
        confirmingDelete ? undefined : (
          <AppButton
            label={editing ? '保存修改' : `添加 · 今天 ${target} 次`}
            fullWidth
            accent={accent}
            onPress={submit}
          />
        )
      }
    >
      <UIText variant="small" tone="muted" style={styles.intro}>
        {editing
          ? '修改后只影响今天的记录；已完成的次数会保留。'
          : '临时项只对今天生效；完成设定的次数后自动标记为完成。'}
      </UIText>

      <View style={styles.field}>
        <UIText variant="caption" tone="muted" style={styles.fieldLabel}>
          要做什么
        </UIText>
        <TextInput
          ref={titleRef}
          value={title}
          onChangeText={(next) => {
            setTitle(next);
            if (error) {
              setError('');
            }
          }}
          maxLength={TEMP_TASK_MAX_TITLE}
          placeholder="如：取快递、给家里打电话"
          placeholderTextColor={palette.faint}
          returnKeyType="done"
          onSubmitEditing={submit}
          style={styles.input}
        />
      </View>

      <View style={styles.field}>
        <View style={styles.labelRow}>
          <UIText variant="caption" tone="muted" style={styles.fieldLabel}>
            今天需要做几次
          </UIText>
          <UIText variant="caption" tone="faint">
            1–{TEMP_TASK_MAX_TARGET} 次
          </UIText>
        </View>

        <View style={styles.counterRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="减少一次"
            disabled={decreaseDisabled}
            onPress={() => step(-1)}
            style={({ pressed }) => [
              styles.stepButton,
              decreaseDisabled && styles.stepDisabled,
              pressed && !decreaseDisabled && { opacity: 0.65 }
            ]}
          >
            <UIText variant="h2" tone="muted" style={styles.stepGlyph}>
              −
            </UIText>
          </Pressable>

          <View style={styles.counterValue}>
            <UIText variant="metric" color={accent}>
              {target}
            </UIText>
            <UIText variant="caption" tone="muted" style={styles.counterUnit}>
              次 / 今天
            </UIText>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="增加一次"
            disabled={increaseDisabled}
            onPress={() => step(1)}
            style={({ pressed }) => [
              styles.stepButton,
              { backgroundColor: accent, borderColor: accent },
              increaseDisabled && styles.stepDisabled,
              pressed && !increaseDisabled && { opacity: 0.8 }
            ]}
          >
            <UIText variant="h2" color={palette.white} style={styles.stepGlyph}>
              ＋
            </UIText>
          </Pressable>
        </View>

        <View style={styles.presets}>
          {TEMP_TARGET_PRESETS.map((preset) => {
            const active = preset === target;
            return (
              <Pressable
                key={preset}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setTarget(preset)}
                style={[
                  styles.preset,
                  active && { backgroundColor: `${accent}16`, borderColor: accent }
                ]}
              >
                <UIText
                  variant="caption"
                  color={active ? accent : palette.muted}
                  style={{ fontWeight: active ? '700' : '500' }}
                >
                  {preset} 次
                </UIText>
              </Pressable>
            );
          })}
        </View>

        <UIText variant="caption" tone="muted" style={styles.counterHint}>
          {target === 1
            ? '做 1 次就完成，点一次 ＋ 即可勾掉。'
            : `完成 ${target} 次后自动勾掉；每完成一次点一下 ＋。`}
        </UIText>
      </View>

      <View style={styles.field}>
        <UIText variant="caption" tone="muted" style={styles.fieldLabel}>
          备注（可选）
        </UIText>
        <TextInput
          value={note}
          onChangeText={setNote}
          maxLength={TEMP_TASK_MAX_NOTE}
          placeholder="如：顺路买牛奶"
          placeholderTextColor={palette.faint}
          returnKeyType="done"
          style={styles.input}
        />
      </View>

      {error ? (
        <UIText variant="small" color={palette.danger} style={styles.error}>
          {error}
        </UIText>
      ) : null}

      {editing && onDelete && task ? (
        confirmingDelete ? (
          <View style={styles.confirmBox}>
            <UIText variant="bodyStrong" color={palette.danger}>
              删除这件临时项？
            </UIText>
            <UIText variant="caption" tone="muted" style={styles.confirmHint}>
              今天已打卡 {task.doneCount}/{task.target} 次，删除后这些记录会一起消失。
            </UIText>
            <View style={styles.confirmActions}>
              <AppButton
                label="取消"
                variant="secondary"
                accent={palette.muted}
                size="sm"
                fullWidth
                onPress={() => setConfirmingDelete(false)}
                style={{ flex: 1 }}
              />
              <AppButton
                label="确认删除"
                accent={palette.danger}
                size="sm"
                fullWidth
                onPress={() => onDelete(task)}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => setConfirmingDelete(true)}
            style={({ pressed }) => [styles.deleteRow, pressed && { opacity: 0.6 }]}
          >
            <UIText variant="small" color={palette.danger} style={styles.deleteText}>
              删除这件临时项
            </UIText>
          </Pressable>
        )
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: 14, lineHeight: 18 },
  field: { marginBottom: 16 },
  fieldLabel: { marginBottom: 6, fontWeight: '700' },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  input: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: palette.surfaceAlt,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  stepButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    alignItems: 'center',
    justifyContent: 'center'
  },
  stepDisabled: { opacity: 0.35 },
  stepGlyph: { fontSize: 20, lineHeight: 24, marginTop: -1 },
  counterValue: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  counterUnit: { paddingBottom: 3 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  preset: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  counterHint: { marginTop: 8 },
  error: { marginTop: -4, marginBottom: 10 },
  deleteRow: {
    alignSelf: 'center',
    paddingHorizontal: space.md,
    paddingVertical: 8,
    marginTop: 2
  },
  deleteText: { fontWeight: '700' },
  confirmBox: {
    borderWidth: 1,
    borderColor: `${palette.danger}33`,
    backgroundColor: palette.dangerTint,
    borderRadius: radius.md,
    padding: 14,
    marginTop: 2
  },
  confirmHint: { marginTop: 4, lineHeight: 18 },
  confirmActions: { flexDirection: 'row', gap: 10, marginTop: 12 }
});
