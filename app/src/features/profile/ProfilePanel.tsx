import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { showDialog } from '../../components/AppDialog';
import { AvatarFrameView } from '../../components/AvatarFrameView';
import type { CheckSnapshot, CheckStore } from '../../check/checkStore';
import { ageFromBirthDate, businessToday, formatML, type Gender } from '../../model/waterGoal';
import { AppAvatar, AppButton, Divider, IconBadge, ListRow, PageScroll, Pill, SectionHeader, Surface, UIText } from '../../ui/primitives';
import { DateField } from '../../ui/DateField';
import { palette, radius } from '../../ui/theme';

const GENDERS: { key: Gender; label: string; icon: string }[] = [
  { key: 'male', label: '男', icon: '♂' },
  { key: 'female', label: '女', icon: '♀' },
  { key: 'other', label: '其他', icon: '○' }
];

function genderLabel(gender: Gender | ''): string {
  return GENDERS.find((item) => item.key === gender)?.label ?? '未填写';
}

export function ProfilePanel({
  snapshot,
  store,
  isGuest,
  displayName,
  avatarUrl,
  avatarFrameUrl,
  onUpgrade,
  onExit,
  onOpenRewards,
  calendar,
  onToggleCalendar,
  onSyncCalendar,
  onClearCalendar,
  accountKind,
  serverBaseUrl
}: {
  snapshot: CheckSnapshot;
  store: CheckStore;
  isGuest: boolean;
  displayName: string;
  avatarUrl?: string;
  avatarFrameUrl?: string;
  onUpgrade?: () => void;
  onExit: () => void;
  onOpenRewards?: () => void;
  onSync?: () => void;
  onOpenSystem?: () => void;
  calendar: { enabled: boolean; supported: boolean; lastSyncLabel: string };
  onToggleCalendar: (next: boolean) => void;
  onSyncCalendar: () => void;
  onClearCalendar: () => void;
  /** 登录方式：本机账号 / 华为账号 / 微信账号；游客由 isGuest 单独表达。 */
  accountKind?: 'huawei' | 'wechat' | 'local';
  serverBaseUrl?: string;
}): React.JSX.Element {
  const [height, setHeight] = useState(snapshot.profile ? String(snapshot.profile.heightCm) : '');
  const [weight, setWeight] = useState(snapshot.profile ? String(Math.round(snapshot.profile.weightG / 1000)) : '');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<Gender | ''>(snapshot.profile?.gender ?? '');
  const [editing, setEditing] = useState(false);
  const age = birthDate ? ageFromBirthDate(birthDate, businessToday()) : snapshot.profile?.age ?? null;

  useEffect(() => {
    if (!snapshot.profile) {
      return;
    }
    setHeight(String(snapshot.profile.heightCm));
    setWeight(String(Math.round(snapshot.profile.weightG / 1000)));
    setGender(snapshot.profile.gender);
  }, [snapshot.profile]);

  const save = async (): Promise<void> => {
    const computedAge = birthDate ? ageFromBirthDate(birthDate, businessToday()) : snapshot.profile?.age ?? null;
    if (!height || !weight || computedAge === null || !gender) {
      showDialog({ title: '请完善档案', message: '身高、体重、出生日期与性别都需要填写' });
      return;
    }
    await store.saveProfile({
      heightCm: Number(height),
      weightG: Number(weight) * 1000,
      age: computedAge,
      gender
    });
    setEditing(false);
  };

  return (
    <>
      <PageScroll>
        <Surface padding={0} radiusValue={radius.xl} style={{ overflow: 'hidden' }}>
          <View style={styles.hero}>
            <View style={styles.heroOrbA} />
            <View style={styles.heroOrbB} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              {avatarFrameUrl ? (
                <AvatarFrameView avatarUrl={avatarUrl} frameAssetUrl={avatarFrameUrl} size={70} />
              ) : (
                <AppAvatar uri={avatarUrl} name={displayName} size={64} accent={palette.brand} ring />
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <UIText variant="h1" numberOfLines={1} style={{ fontSize: 22 }}>
                  {displayName}
                </UIText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7 }}>
                  <Pill
                    label={
                      isGuest
                        ? '游客模式'
                        : accountKind === 'local'
                          ? '本机账号'
                          : accountKind === 'wechat'
                            ? '微信账号'
                            : '华为账号'
                    }
                    accent={isGuest ? palette.muted : palette.brand}
                  />
                  <Pill
                    label={isGuest ? '本地保存' : '云端同步'}
                    accent={isGuest ? palette.muted : palette.success}
                    tone="outline"
                  />
                </View>
              </View>
            </View>
            <View style={styles.heroStats}>
              <View style={{ flex: 1 }}>
                <UIText variant="caption" tone="muted">每日目标</UIText>
                <UIText variant="bodyStrong" color={palette.accentDeep} style={{ marginTop: 3 }}>
                  {snapshot.targetMl > 0 ? formatML(snapshot.targetMl) : '待完善档案'}
                </UIText>
              </View>
              <View style={styles.heroDivider} />
              <View style={{ flex: 1, paddingLeft: 14 }}>
                <UIText variant="caption" tone="muted">账号状态</UIText>
                <UIText variant="bodyStrong" color={isGuest ? palette.muted : palette.success} style={{ marginTop: 3 }}>
                  {isGuest ? '未登录' : '已连接'}
                </UIText>
              </View>
            </View>
          </View>
        </Surface>

        <SectionHeader
          title="身体档案"
          caption={snapshot.profile ? '目标量依据档案自动计算，变更次日生效' : '填写后自动计算每日饮水目标'}
          actionLabel={editing ? '收起' : snapshot.profile ? '修改' : undefined}
          onAction={editing || snapshot.profile ? () => setEditing((value) => !value) : undefined}
          style={{ marginTop: 22 }}
        />

        {!editing && snapshot.profile ? (
          <Surface>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <ProfileMetric label="身高" value={`${snapshot.profile.heightCm}`} unit="cm" />
              <ProfileMetric label="体重" value={`${Math.round(snapshot.profile.weightG / 1000)}`} unit="kg" />
              <ProfileMetric label="年龄" value={`${snapshot.profile.age}`} unit="岁" />
              <ProfileMetric label="性别" value={genderLabel(snapshot.profile.gender)} unit="" />
            </View>
            <Divider style={{ marginVertical: 12 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <UIText variant="small" tone="muted">
                每日建议饮水
              </UIText>
              <UIText variant="bodyStrong" color={palette.accentDeep}>
                {snapshot.targetMl > 0 ? formatML(snapshot.targetMl) : '待计算'}
              </UIText>
            </View>
          </Surface>
                ) : !editing ? (
          <Surface>
            <UIText variant="bodyStrong">还没有身体档案</UIText>
            <UIText variant="small" tone="muted" style={{ marginTop: 4, lineHeight: 19 }}>
              填写身高、体重、出生日期和性别后，自动计算每日建议饮水量。
            </UIText>
            <AppButton
              label="去完善"
              fullWidth
              onPress={() => setEditing(true)}
              style={{ marginTop: 12 }}
              testID="complete-profile"
            />
          </Surface>
        ) : (
          <Surface>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <ProfileField label="身高" unit="cm" value={height} onChange={setHeight} />
              <ProfileField label="体重" unit="kg" value={weight} onChange={setWeight} />
            </View>
            <View style={styles.field}>
              <UIText variant="caption" tone="muted" style={styles.fieldLabel}>
                出生日期
              </UIText>
              <DateField
                value={birthDate}
                onChange={setBirthDate}
                accent={palette.brand}
                placeholder="选择出生日期"
              />
              <UIText variant="caption" tone="faint" style={{ marginTop: 5 }}>
                {age !== null ? `${age} 岁` : '用于计算饮水目标'}
              </UIText>
            </View>
            <UIText variant="caption" tone="muted" style={styles.fieldLabel}>
              性别
            </UIText>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {GENDERS.map((item) => {
                const active = gender === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    onPress={() => setGender(item.key)}
                    style={[
                      styles.gender,
                      active && { borderColor: palette.brand, backgroundColor: palette.brandTint }
                    ]}
                  >
                    <UIText variant="small" color={active ? palette.brand : palette.muted} style={{ fontWeight: active ? '700' : '500' }}>
                      {item.icon} {item.label}
                    </UIText>
                  </Pressable>
                );
              })}
            </View>
            <UIText variant="caption" tone="faint" style={{ marginTop: 10, lineHeight: 17 }}>
              {age === null ? '填写出生日期后自动计算年龄' : `年龄：${age} 岁`} · 目标量 = 体重与标准体重加权 × 年龄/性别系数，仅供参考。
            </UIText>
            <AppButton
              label="保存档案"
              fullWidth
              onPress={() => void save()}
              style={{ marginTop: 12 }}
              testID="save-profile"
            />
            {snapshot.profile ? (
              <AppButton label="取消修改" variant="ghost" onPress={() => setEditing(false)} style={{ marginTop: 2 }} />
            ) : null}
          </Surface>
        )}

        <SectionHeader
          title="日历"
          caption="把有日期的未完成条目写进系统日历提醒"
          style={{ marginTop: 22 }}
        />
        <Surface>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <IconBadge icon="历" accent={palette.brand} size={36} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <UIText variant="bodyStrong">华为日历</UIText>
                {calendar.enabled ? (
                  <Pill label="已开启" accent={palette.brand} tone="outline" />
                ) : null}
              </View>
              <UIText variant="caption" tone="muted" style={{ marginTop: 2, lineHeight: 17 }}>
                {!calendar.supported
                  ? '当前平台不支持写入系统日历，请在 Android 手机上使用'
                  : calendar.enabled
                    ? calendar.lastSyncLabel || '已开启，等待首次同步'
                    : '开启后把有日期的未完成条目写进「checkism 待办」'}
              </UIText>
            </View>
            <Switch
              value={calendar.enabled}
              disabled={!calendar.supported}
              onValueChange={onToggleCalendar}
              trackColor={{ false: palette.line, true: `${palette.brand}66` }}
              thumbColor={calendar.enabled ? palette.brand : palette.faint}
            />
          </View>
          {calendar.enabled ? (
            <>
              <Divider style={{ marginVertical: 12 }} />
              <View style={styles.calendarActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={onSyncCalendar}
                  style={styles.calendarAction}
                >
                  <UIText variant="caption" color={palette.brand} style={{ fontWeight: '700' }}>
                    立即同步
                  </UIText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={onClearCalendar}
                  style={styles.calendarAction}
                >
                  <UIText variant="caption" color={palette.danger} style={{ fontWeight: '700' }}>
                    清除日历
                  </UIText>
                </Pressable>
              </View>
            </>
          ) : null}
        </Surface>

        {!isGuest && onOpenRewards ? (
          <>
            <SectionHeader title="积分与奖励" style={{ marginTop: 22 }} />
            <Surface padding={4}>
              <ListRow
                icon="礼"
                title="签到与积分商城"
                subtitle="每日签到领积分，兑换头像框与清单奖品"
                accent={palette.brand}
                onPress={onOpenRewards}
                right={<UIText variant="bodyStrong" tone="faint">›</UIText>}
                last
              />
            </Surface>
          </>
        ) : null}

        <SectionHeader title="账号" style={{ marginTop: 22 }} />
        <Surface padding={4}>
          {serverBaseUrl ? (
            <ListRow
              icon="服"
              title="当前服务器"
              subtitle={serverBaseUrl}
              accent={palette.inkSoft}
            />
          ) : null}
          {isGuest && onUpgrade ? (
            <ListRow
              icon="登"
              title="登录 / 切换账号"
              subtitle="可使用华为账号、本机账号，或继续游客预览"
              accent={palette.brand}
              onPress={onUpgrade}
              right={<UIText variant="bodyStrong" tone="faint">›</UIText>}
            />
          ) : null}
          <ListRow
            icon={isGuest ? '客' : '账'}
            title={
              isGuest
                ? '游客身份'
                : accountKind === 'local'
                  ? '本机账号'
                  : accountKind === 'wechat'
                    ? '微信账号'
                    : '华为账号'
            }
            subtitle={
              isGuest
                ? '退出后本机游客数据仍会保留'
                : accountKind === 'local'
                  ? '账号保存在当前自托管服务器'
                  : '会话失效后需要重新授权'
            }
            accent={isGuest ? palette.muted : palette.brand}
          />
          <ListRow
            icon="退"
            title={isGuest ? '退出游客模式' : '退出登录'}
            subtitle="不会删除历史记录"
            accent={palette.danger}
            onPress={() =>
              showDialog({
                title: isGuest ? '退出游客模式' : '退出登录',
                message: '确定退出？',
                confirmText: '退出',
                destructive: true,
                onConfirm: onExit
              })
            }
            last
          />
        </Surface>

        <UIText variant="caption" tone="faint" align="center" style={{ marginTop: 22, lineHeight: 17 }}>
          check · 每日健康清单{'\n'}目标量仅作日常参考，不构成医学建议。
        </UIText>
      </PageScroll>
    </>
  );
}


function ProfileMetric({ label, value, unit }: { label: string; value: string; unit: string }): React.JSX.Element {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 2 }}>
        <UIText variant="h2">{value}</UIText>
        {unit ? (
          <UIText variant="caption" tone="muted">
            {unit}
          </UIText>
        ) : null}
      </View>
      <UIText variant="caption" tone="muted" style={{ marginTop: 2 }}>
        {label}
      </UIText>
    </View>
  );
}

function ProfileField({
  label,
  unit,
  value,
  onChange
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
}): React.JSX.Element {
  return (
    <View style={{ flex: 1 }}>
      <UIText variant="caption" tone="muted" style={styles.fieldLabel}>
        {label} {unit}
      </UIText>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="number-pad"
        style={styles.input}
        accessibilityLabel={`${label} ${unit}`}
        placeholder="—"
        placeholderTextColor={palette.faint}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: palette.brandTint,
    padding: 20,
    overflow: 'hidden'
  },
  heroOrbA: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(199,0,11,0.08)',
    top: -95,
    right: -60
  },
  heroOrbB: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.45)',
    bottom: -70,
    left: -35
  },
  heroStats: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(199,0,11,0.12)'
  },
  heroDivider: {
    width: 1,
    backgroundColor: 'rgba(199,0,11,0.14)',
    marginHorizontal: 14
  },
  field: { marginTop: 12 },
  fieldLabel: { marginBottom: 5, fontWeight: '700' },
  dateField: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  gender: {
    flex: 1,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingVertical: 9,
    alignItems: 'center'
  },
  calendarActions: {
    flexDirection: 'row',
    gap: 8
  },
  calendarAction: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: radius.sm,
    backgroundColor: palette.surfaceAlt
  },
  input: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '600',
    color: palette.ink
  }
});
