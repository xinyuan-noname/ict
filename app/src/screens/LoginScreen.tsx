import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ApiError, NetworkError, ProtocolError } from '../api/client';
import { userMessageFor } from '../shared/errorCatalog';
import { normalizeServerUrl } from '../shared/serverConfig';
import { AppButton, BrandMark, Pill, Surface, UIText } from '../ui/primitives';
import { palette, radius, shadow, space } from '../ui/theme';

export interface LoginScreenWeChat {
  available: boolean;
  reason?: string;
  loading?: boolean;
  onLogin: () => void;
}

export type LoginMode = 'huawei' | 'local';

export interface LoginScreenLocalAuth {
  onLogin: (username: string, password: string) => Promise<void>;
  onRegister: (username: string, password: string) => Promise<void>;
}

export interface LoginScreenProps {
  loading: boolean;
  errorCode?: string;
  errorMessage?: string;
  traceId?: string;
  onLogin: () => void;
  onGuest?: () => void;
  loginDisabled?: boolean;
  loginHint?: string;
  /** 游客入口是否为主操作（Web：华为登录禁用，游客是唯一主路径） */
  guestPrimary?: boolean;
  /** Web 微信登录能力；三端不传时渲染与现状完全等价 */
  wechat?: LoginScreenWeChat;
  /** 当前连接的服务器地址；由 AppRoot 注入 */
  serverBaseUrl?: string;
  /** 官方 / 同源默认地址，用于「恢复默认」与标识 */
  officialServerBaseUrl?: string;
  isCustomServer?: boolean;
  onServerChange?: (url: string | null) => Promise<void>;
  /** 自托管服务器上的本机账号（用户名 + 密码）；不依赖华为账号 */
  localAuth?: LoginScreenLocalAuth;
  /** 自托管服务器首次进入时默认切到本机账号，其它情况保持华为/游客路径 */
  initialMode?: LoginMode;
}

const FEATURES = [
  { glyph: '条', name: '一次性条目', hint: '完成就结束', color: palette.accent },
  { glyph: '清', name: '清单', hint: '拆分大目标', color: palette.accent },
  { glyph: '历', name: '日历回看', hint: '计划与完成', color: palette.accent },
  { glyph: '统', name: '统计目标', hint: '日周季目标', color: palette.accent }
];

export function LoginScreen({
  loading,
  errorCode,
  errorMessage,
  traceId,
  onLogin,
  onGuest,
  loginDisabled,
  loginHint,
  guestPrimary,
  wechat,
  serverBaseUrl,
  officialServerBaseUrl,
  isCustomServer,
  onServerChange,
  localAuth,
  initialMode
}: LoginScreenProps): React.JSX.Element {
  const [mode, setMode] = useState<LoginMode>(initialMode ?? 'huawei');
  const [showServerEditor, setShowServerEditor] = useState(false);
  const [serverInput, setServerInput] = useState(serverBaseUrl ?? officialServerBaseUrl ?? '');
  const [serverError, setServerError] = useState<string | undefined>(undefined);
  const [serverBusy, setServerBusy] = useState(false);
  const [localUsername, setLocalUsername] = useState('');
  const [localPassword, setLocalPassword] = useState('');
  const [localBusy, setLocalBusy] = useState(false);
  const [localError, setLocalError] = useState<string | undefined>(undefined);

  useEffect(() => {
    setServerInput(serverBaseUrl ?? officialServerBaseUrl ?? '');
  }, [serverBaseUrl, officialServerBaseUrl]);

  const hasLocalAuth = Boolean(localAuth);
  const activeMode: LoginMode = hasLocalAuth ? mode : 'huawei';
  const message = errorMessage ?? (errorCode ? userMessageFor(errorCode) : undefined);
  const showCode = errorCode !== undefined && errorCode !== 'AUTH_002';
  const showWeChat = Boolean(wechat);
  const wechatEnabled = wechat?.available === true;
  const wechatLoading = loading || wechat?.loading === true;
  const busy = loading || wechatLoading || localBusy;
  const huaweiDisabled = loading || loginDisabled || (showWeChat && !wechatEnabled);
  const guestIsPrimary = Boolean(guestPrimary) && !hasLocalAuth && !(showWeChat && wechatEnabled);

  const applyServer = async (): Promise<void> => {
    if (!onServerChange) return;
    const checked = normalizeServerUrl(serverInput);
    if (!checked.ok) {
      setServerError(checked.message);
      return;
    }
    setServerBusy(true);
    setServerError(undefined);
    try {
      await onServerChange(checked.url);
      setShowServerEditor(false);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : '保存服务器地址失败');
    } finally {
      setServerBusy(false);
    }
  };

  const resetServer = async (): Promise<void> => {
    if (!onServerChange) return;
    setServerBusy(true);
    setServerError(undefined);
    try {
      await onServerChange(null);
      setShowServerEditor(false);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : '恢复默认服务器失败');
    } finally {
      setServerBusy(false);
    }
  };

  const submitLocal = async (kind: 'login' | 'register'): Promise<void> => {
    if (!localAuth || localBusy) return;
    const username = localUsername.trim();
    if (!username || !localPassword) {
      setLocalError('请输入账号和密码');
      return;
    }
    if (kind === 'register' && (username.length < 2 || localPassword.length < 8)) {
      setLocalError('账号至少 2 个字符，密码至少 8 个字符');
      return;
    }
    setLocalBusy(true);
    setLocalError(undefined);
    try {
      if (kind === 'register') {
        await localAuth.onRegister(username, localPassword);
      } else {
        await localAuth.onLogin(username, localPassword);
      }
    } catch (err) {
      setLocalError(localAuthMessage(err, kind));
      setLocalBusy(false);
    }
  };

  const guestEntry = onGuest ? (
    guestIsPrimary ? (
      <AppButton
        label="游客进入预览"
        onPress={onGuest}
        disabled={busy}
        fullWidth
        size="lg"
        accent={palette.brand}
        style={{ marginTop: 10 }}
        testID="guest-entry"
      />
    ) : (
      <Pressable
        accessibilityRole="button"
        testID="guest-entry"
        disabled={busy}
        onPress={onGuest}
        style={({ pressed }) => [styles.guestButton, pressed && { opacity: 0.65 }]}
      >
        <UIText variant="bodyStrong" color={palette.brand}>
          游客进入预览
        </UIText>
        <UIText variant="caption" tone="muted">
          无需账号 · 数据保存在本机
        </UIText>
      </Pressable>
    )
  ) : null;

  return (
    <View style={styles.root}>
      <View style={styles.blobRed} />
      <View style={styles.blobBlue} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandRow}>
          <BrandMark size={40} />
          <View>
            <UIText variant="h2" style={{ fontSize: 21, lineHeight: 25 }}>
              check
            </UIText>
            <UIText variant="caption" tone="muted">
              条目 · 清单 · 日历 · 统计
            </UIText>
          </View>
        </View>

        <View style={styles.hero}>
          <Pill
            label={activeMode === 'local' ? 'SELF-HOSTED · 本机账号' : 'HUAWEI ID · 安全登录'}
            accent={activeMode === 'local' ? palette.accent : palette.brand}
          />
          <UIText variant="display" style={styles.heroTitle}>
            今天，也从{'\n'}一件小事开始。
          </UIText>
          <UIText variant="body" tone="muted" style={styles.heroText}>
            把要做的事拆成一条条一次性条目，归入清单；日历回看，统计记录每日数值。
          </UIText>
        </View>

        <Surface padding={14} radiusValue={radius.lg} style={styles.featureCard}>
          <View style={styles.featureGrid}>
            {FEATURES.map((item) => (
              <View key={item.name} style={styles.featureItem}>
                <View style={[styles.featureIcon, { backgroundColor: `${item.color}14` }]}>
                <UIText variant="bodyStrong" color={item.color} style={{ fontSize: 16 }}>
                  {item.glyph}
                </UIText>
                </View>
                <View>
                  <UIText variant="bodyStrong" style={{ fontSize: 13 }}>
                    {item.name}
                  </UIText>
                  <UIText variant="caption" tone="faint">
                    {item.hint}
                  </UIText>
                </View>
              </View>
            ))}
          </View>
        </Surface>

        <Surface style={styles.loginCard}>
          {hasLocalAuth ? (
            <View style={styles.modeTabs}>
              {(
                [
                  ['huawei', '华为账号'],
                  ['local', '本机账号']
                ] as const
              ).map(([key, label]) => {
                const active = activeMode === key;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    testID={`login-mode-${key}`}
                    onPress={() => {
                      setMode(key);
                      setLocalError(undefined);
                    }}
                    style={[styles.modeTab, active && styles.modeTabActive]}
                  >
                    <UIText variant="caption" color={active ? palette.brand : palette.muted} style={{ fontWeight: active ? '700' : '500' }}>
                      {label}
                    </UIText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {onServerChange ? (
            <View style={styles.serverBlock}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <UIText variant="caption" tone="muted" style={{ fontWeight: '600' }}>
                  当前服务器 · {isCustomServer ? '自托管' : '默认'}
                </UIText>
                <UIText variant="small" numberOfLines={1} style={{ marginTop: 2 }}>
                  {serverBaseUrl ?? ''}
                </UIText>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowServerEditor((value) => !value)}
                hitSlop={8}
                style={({ pressed }) => [styles.linkButton, pressed && { opacity: 0.6 }]}
              >
                <UIText variant="caption" color={palette.accent} style={{ fontWeight: '700' }}>
                  {showServerEditor ? '收起' : '更换'}
                </UIText>
              </Pressable>
            </View>
          ) : null}

          {showServerEditor && onServerChange ? (
            <View style={styles.serverEditor}>
              <TextInput
                value={serverInput}
                onChangeText={setServerInput}
                placeholder="https://你的服务器地址"
                placeholderTextColor={palette.faint}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={styles.input}
                testID="server-url-input"
              />
              <View style={styles.serverActions}>
                <AppButton
                  label="连接服务器"
                  onPress={() => void applyServer()}
                  loading={serverBusy}
                  size="sm"
                  accent={palette.accent}
                  testID="server-connect"
                />
                {isCustomServer ? (
                  <AppButton
                    label="恢复默认"
                    variant="ghost"
                    onPress={() => void resetServer()}
                    disabled={serverBusy}
                    size="sm"
                    accent={palette.muted}
                    testID="server-reset"
                  />
                ) : null}
              </View>
              {serverError ? (
                <UIText variant="caption" color={palette.danger} style={{ marginTop: 6 }}>
                  {serverError}
                </UIText>
              ) : null}
              <UIText variant="caption" tone="muted" style={styles.serverHint}>
                自托管服务器可用 tunnel-deploy 暴露为 HTTPS 地址；切换服务器会回到登录页，账号仅属于各自服务器。
              </UIText>
            </View>
          ) : null}

          {activeMode === 'huawei' && message ? (
            <View style={styles.banner}>
              <UIText variant="bodyStrong" color={palette.danger} style={{ fontSize: 13 }}>
                {message}
              </UIText>
              {showCode ? (
                <UIText variant="caption" tone="muted" style={{ marginTop: 3 }}>
                  {errorCode}
                  {traceId ? ` · traceId ${traceId}` : ''}
                </UIText>
              ) : null}
            </View>
          ) : null}

          <UIText variant="h2" style={{ fontSize: 19 }}>
            {activeMode === 'local' ? '本机账号登录' : showWeChat ? '登录 check' : '华为账号登录'}
          </UIText>
          <UIText variant="small" tone="muted" style={{ marginTop: 3, marginBottom: 16 }}>
            {activeMode === 'local' ? '账号保存在当前服务器，无需华为账号。' : '三端同一账号，数据在云端同步。'}
          </UIText>

          {activeMode === 'huawei' ? (
            <>
          {showWeChat && wechatEnabled ? (
            <Pressable
              accessibilityRole="button"
              testID="wechat-login"
              disabled={busy}
              onPress={wechat?.onLogin}
              style={({ pressed }) => [styles.wechatButton, busy && styles.disabled, pressed && { opacity: 0.82 }]}
            >
              {wechat?.loading ? (
                <ActivityIndicator color={palette.white} size="small" />
              ) : (
                <>
                  <UIText variant="bodyStrong" color={palette.white}>
                    微信登录
                  </UIText>
                  <UIText variant="caption" color="rgba(255,255,255,0.72)">
                    Web 版推荐
                  </UIText>
                </>
              )}
            </Pressable>
          ) : null}
          {showWeChat && !wechatEnabled ? (
            <View style={styles.wechatHint}>
              <UIText variant="caption" color={palette.warning} style={{ fontWeight: '600' }}>
                微信登录暂不可用
              </UIText>
              <UIText variant="caption" tone="muted">
                可直接使用游客模式完整体验清单
              </UIText>
            </View>
          ) : null}

          {!loginDisabled ? (
            <AppButton
              label="华为账号登录"
              onPress={onLogin}
              disabled={huaweiDisabled}
              loading={loading}
              fullWidth
              accent={palette.brand}
              size="lg"
              style={{ marginTop: showWeChat ? 10 : 0 }}
            />
          ) : null}

          {guestEntry}

          {loginDisabled && loginHint ? (
            <View style={styles.hintBox}>
              <UIText variant="caption" tone="muted" style={{ textAlign: 'center', lineHeight: 17 }}>
                {loginHint}
              </UIText>
            </View>
          ) : null}
            </>
          ) : (
            <>
              {localError ? (
                <View style={styles.banner}>
                  <UIText variant="bodyStrong" color={palette.danger} style={{ fontSize: 13 }}>
                    {localError}
                  </UIText>
                </View>
              ) : null}
              <UIText variant="caption" tone="muted" style={styles.fieldLabel}>
                账号
              </UIText>
              <TextInput
                value={localUsername}
                onChangeText={setLocalUsername}
                placeholder="2–24 个字符"
                placeholderTextColor={palette.faint}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                testID="local-username"
              />
              <UIText variant="caption" tone="muted" style={styles.fieldLabel}>
                密码
              </UIText>
              <TextInput
                value={localPassword}
                onChangeText={setLocalPassword}
                placeholder="至少 8 个字符"
                placeholderTextColor={palette.faint}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                testID="local-password"
              />
              <AppButton
                label="本机账号登录"
                onPress={() => void submitLocal('login')}
                loading={localBusy}
                disabled={localBusy}
                fullWidth
                accent={palette.brand}
                size="lg"
                style={{ marginTop: 14 }}
                testID="local-login"
              />
              <AppButton
                label="注册并登录"
                variant="secondary"
                onPress={() => void submitLocal('register')}
                disabled={localBusy}
                fullWidth
                accent={palette.accent}
                style={{ marginTop: 8 }}
                testID="local-register"
              />
              {guestEntry}
              <UIText variant="caption" tone="muted" style={{ marginTop: 12, lineHeight: 18 }}>
                注册后即为当前服务器上的本机账号；不同服务器的账号互不相通。
              </UIText>
            </>
          )}

          <View style={styles.safeRow}>
            <UIText variant="caption" tone="faint">
              {activeMode === 'local'
                ? '账号与密码保存在当前服务器 · 不连接华为账号'
                : '🔒 仅用于健康清单记录 · 不收集密码'}
            </UIText>
          </View>
        </Surface>

        <UIText variant="caption" tone="faint" align="center" style={{ marginTop: 18, lineHeight: 18 }}>
          登录即表示同意用户协议与隐私政策{'\n'}
          check · Huawei ICT Competition Demo
        </UIText>
      </ScrollView>
    </View>
  );
}

function localAuthMessage(err: unknown, kind: 'login' | 'register'): string {
  if (err instanceof ApiError) {
    if (err.code === 'AUTH_007') return '操作过于频繁，请稍后再试';
    if (err.code === 'AUTH_010') return '账号不可用，请联系服务器管理员';
    if (err.code === 'AUTH_006') {
      return kind === 'register'
        ? '注册失败：账号已存在，或账号 / 密码格式不符合要求'
        : '账号或密码不正确';
    }
    return '登录失败，请稍后重试';
  }
  if (err instanceof NetworkError) return '无法连接该服务器，请检查地址和网络';
  if (err instanceof ProtocolError) return '服务器响应异常，请确认服务器地址与服务版本';
  return '操作失败，请稍后重试';
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.canvas, overflow: 'hidden' },
  blobRed: {
    position: 'absolute',
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: palette.brand,
    opacity: 0.055,
    top: -160,
    right: -120
  },
  blobBlue: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: '#2F80ED',
    opacity: 0.05,
    bottom: -120,
    left: -100
  },
  scroll: { paddingHorizontal: space.xl, paddingTop: 20, paddingBottom: 28 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hero: { marginTop: 26 },
  heroTitle: { marginTop: 14, fontSize: 34, lineHeight: 42 },
  heroText: { marginTop: 10, maxWidth: 380, lineHeight: 22 },
  featureCard: { marginTop: 20, backgroundColor: palette.surfaceAlt },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 },
  featureItem: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 9 },
  featureIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  loginCard: { marginTop: 16, ...shadow.card },
  modeTabs: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    backgroundColor: palette.canvasDeep,
    borderRadius: radius.controlSmall,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 3,
    gap: 2,
    marginBottom: 12
  },
  modeTab: {
    minHeight: 34,
    minWidth: 82,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12
  },
  modeTabActive: { backgroundColor: palette.surface, ...shadow.control },
  serverBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: palette.lineSoft,
    paddingTop: 11,
    marginBottom: 12
  },
  serverEditor: {
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceAlt,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 14
  },
  serverActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8
  },
  serverHint: { marginTop: 8, lineHeight: 17 },
  linkButton: { paddingVertical: 6, paddingHorizontal: 2 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.controlSmall,
    backgroundColor: palette.surfaceAlt,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: palette.ink
  },
  fieldLabel: { marginTop: 2, marginBottom: 5, fontWeight: '700' },
  banner: {
    backgroundColor: palette.dangerTint,
    borderWidth: 1,
    borderColor: `${palette.danger}26`,
    borderRadius: radius.sm,
    padding: 10,
    marginBottom: 14
  },
  wechatButton: {
    minHeight: 48,
    borderRadius: radius.pill,
    backgroundColor: '#07C160',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8
  },
  disabled: { opacity: 0.45 },
  wechatHint: {
    backgroundColor: palette.warningTint,
    borderWidth: 1,
    borderColor: `${palette.warning}26`,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    alignItems: 'center',
    gap: 2,
    marginBottom: 10
  },
  guestButton: {
    marginTop: 12,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2
  },
  hintBox: { marginTop: 4, paddingHorizontal: 6 },
  safeRow: { marginTop: 14, alignItems: 'center' }
});
