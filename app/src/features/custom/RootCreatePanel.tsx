import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { CustomPlanApi } from '../../api/customPlanApi';
import type { CustomPlan, CustomPlanMode } from '../../model/customPlan';
import { AppButton, PageScroll, Surface, UIText } from '../../ui/primitives';
import { palette, radius, useTheme } from '../../ui/theme';

const API = new CustomPlanApi();

export interface RootCreatePanelProps {
  mode: CustomPlanMode;
  authToken?: string;
  isGuest: boolean;
  onNeedLogin?: () => void;
  onCreate: (plan: CustomPlan) => void;
  onCancel: () => void;
}

export function RootCreatePanel({
  mode,
  authToken,
  isGuest,
  onNeedLogin,
  onCreate,
  onCancel
}: RootCreatePanelProps): React.JSX.Element {
  const { feature } = useTheme();
  const [title, setTitle] = useState('');
  const [need, setNeed] = useState('');
  const [deadline, setDeadline] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const createEmpty = (): void => {
    const name = title.trim();
    if (!name) {
      return;
    }
    onCreate({
      title: name,
      icon: '📋',
      description: '一级清单',
      mode,
      deadline: mode === 'deadline' ? deadline.trim() || undefined : undefined,
      skills: []
    });
  };

  const generate = async (): Promise<void> => {
    const name = title.trim();
    if (!name) {
      return;
    }
    if (isGuest) {
      onNeedLogin?.();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await API.generate(
        authToken ?? '',
        need.trim() || `围绕「${name}」制定一份可执行的清单规划。`,
        mode === 'deadline' ? 'deadline' : 'recurring',
        mode === 'deadline' ? deadline.trim() || undefined : undefined
      );
      onCreate({
        ...result.plan,
        title: name,
        icon: '📋',
        description: need.trim() || result.plan.description,
        mode,
        deadline: mode === 'deadline' ? deadline.trim() || result.plan.deadline : undefined
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageScroll>
      <Surface>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <UIText variant="h2">{mode === 'deadline' ? '新建截止性一级清单' : '新建重复性一级清单'}</UIText>
            <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
              一级只负责分组，不区分类型；二级清单再选择超过 / 限额 / 完成 / 多形式。
            </UIText>
          </View>
          <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8}>
            <UIText variant="caption" tone="muted">取消</UIText>
          </Pressable>
        </View>

        <UIText variant="caption" tone="muted" style={styles.label}>一级标题</UIText>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="例如：考研、健身、读书"
          placeholderTextColor={palette.faint}
          style={styles.input}
        />

        {mode === 'deadline' ? (
          <>
            <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 14 }]}>截止日期</UIText>
            <TextInput
              value={deadline}
              onChangeText={setDeadline}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={palette.faint}
              style={styles.input}
            />
          </>
        ) : null}

        <UIText variant="caption" tone="muted" style={[styles.label, { marginTop: 14 }]}>AI 规划描述</UIText>
        <TextInput
          value={need}
          onChangeText={setNeed}
          multiline
          placeholder="例如：用 3 个月准备考研，每天安排数学、英语和政治。"
          placeholderTextColor={palette.faint}
          style={[styles.input, styles.textarea]}
        />
        <UIText variant="caption" tone="faint" style={{ marginTop: 6 }}>
          AI 会生成这份一级清单以及下面的二级清单草稿。
        </UIText>
        {error ? <UIText variant="caption" color={palette.danger} style={{ marginTop: 8 }}>{error}</UIText> : null}

        <AppButton
          label={busy ? '正在规划…' : mode === 'deadline' ? 'AI 生成截止性一级清单' : 'AI 生成一级清单'}
          fullWidth
          accent={feature.custom.main}
          disabled={busy || !title.trim()}
          onPress={() => void generate()}
          style={{ marginTop: 14 }}
        />
        <AppButton
          label="不用 AI，先建空的一级清单"
          variant="ghost"
          fullWidth
          accent={feature.custom.main}
          disabled={!title.trim()}
          onPress={createEmpty}
          style={{ marginTop: 8 }}
        />
      </Surface>
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
  label: { fontWeight: '700', marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 11,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink
  },
  textarea: { minHeight: 112, textAlignVertical: 'top' }
});
