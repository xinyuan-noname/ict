import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { AuthApi } from './src/api/authApi';
import { ApiClient } from './src/api/client';
import { AppRoot } from './src/app/AppRoot';
import { AppFrame } from './src/app/AppFrame';
import { AuthProvider } from './src/auth/AuthProvider';
import { NativeAccountKitProvider } from './src/auth/providers/nativeAccountKit';
import { WebOAuthProvider, WindowsCapabilityProbe } from './src/auth/providers/webOAuth';
import { WebUnsupportedProvider } from './src/auth/providers/webUnsupported';
import { AppDialogHost } from './src/components/AppDialog';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import type { AuthProviderStrategy, CapabilityProbe } from './src/auth/providers/types';
import { RewardsApi } from './src/api/rewardsApi';
import { CheckApi } from './src/api/checkApi';
import { CheckStore } from './src/check/checkStore';
import { SportApi } from './src/api/sportApi';
import { SportStore } from './src/sport/sportStore';
import { SyncClient } from './src/api/syncClient';
import { SyncEngine } from './src/sync/syncEngine';
import { SyncQueue } from './src/sync/syncQueue';
import { RewardsStore } from './src/rewards/rewardsStore';
import { GuestNetworkGuard } from './src/guest/GuestNetworkGuard';
import { GuestStore } from './src/guest/GuestStore';
import { AsyncStorageGuestStorage } from './src/guest/GuestStorage';
import { KeychainVault } from './src/native/SecureVault';
import {
  APP_VERSION,
  WINDOWS_REDIRECT_URI,
  clientAllowInsecure,
  clientBaseUrl,
  officialClientBaseUrl,
  setRuntimeBaseUrl
} from './src/shared/config';
import {
  loadStoredServerUrl,
  normalizeServerUrl,
  readStoredServerUrlSync,
  saveStoredServerUrl
} from './src/shared/serverConfig';
import { WeChatAuthApi, weChatOrigin } from './src/api/wechatAuthApi';
import { takePendingWeChatCallback } from './src/web/wechatCallback';
import { ThemeProvider } from './src/ui/theme';
import { BrandMark, UIText } from './src/ui/primitives';

// Web 端可同步读取本地服务器设置，避免首屏闪动；原生端在 AppContent 中异步加载。
const initialWebServerBaseUrl = Platform.OS === 'web' ? readStoredServerUrlSync() : null;
if (Platform.OS === 'web') {
  setRuntimeBaseUrl(initialWebServerBaseUrl);
}

export interface AppDependencies {
  baseUrl?: string;
  authorizeUrl?: string;
  provider?: AuthProviderStrategy;
  capability?: CapabilityProbe;
  guard?: GuestNetworkGuard;
  resumeGuestOnBoot?: boolean;
  wechatApi?: WeChatAuthApi;
}

// 微信仅 Web：同源请求；仅本地回环允许 http（生产必须 https）。
function createWeChatApi(): WeChatAuthApi | undefined {
  if (Platform.OS !== 'web') {
    return undefined;
  }
  const origin = weChatOrigin();
  if (!origin) {
    return undefined;
  }
  const localOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return new WeChatAuthApi(
    new ApiClient({ baseUrl: origin, allowInsecure: __DEV__ || localOrigin })
  );
}

export function buildAuthProvider(deps: AppDependencies = {}): AuthProvider {
  const client = new ApiClient({
    baseUrl: deps.baseUrl ?? clientBaseUrl(),
    allowInsecure: clientAllowInsecure(),
    guard: deps.guard
  });
  const api = new AuthApi(client);
  const isWeb = Platform.OS === 'web';
  const isWindows = Platform.OS === 'windows' || process.env.RN_PLATFORM === 'windows';
  // 微信仅 Web：同源请求，不读 defaultBaseUrl（P5）。三端不构造该 API。
  const wechatApi = deps.wechatApi ?? createWeChatApi();
  const strategy =
    deps.provider ??
    (isWeb
      ? new WebUnsupportedProvider()
      : isWindows
        ? new WebOAuthProvider({
            authorizeUrl: deps.authorizeUrl ?? 'https://oauth-login.cloud.huawei.com/oauth2/v3/authorize',
            redirectUri: WINDOWS_REDIRECT_URI
          })
        : new NativeAccountKitProvider());
  return new AuthProvider({
    api,
    vault: new KeychainVault(),
    provider: strategy,
    capability: deps.capability ?? (isWindows ? new WindowsCapabilityProbe() : undefined),
    clientVersion: APP_VERSION,
    guestStore: new GuestStore({ storage: new AsyncStorageGuestStorage() }),
    networkGuard: deps.guard,
    // Web 首屏固定为登录页：不自动恢复游客档案，点击「游客进入预览」时才复用。
    resumeGuestOnBoot: deps.resumeGuestOnBoot ?? !isWeb,
    wechatApi
  });
}

// 依赖构造放在 AppContent 内：异常会落在 ErrorBoundary 之内，避免整棵树被卸载成白屏。
export default function App(): React.JSX.Element {
  return (
    <ThemeProvider>
      <AppFrame>
        <ErrorBoundary>
          <AppContent />
          <AppDialogHost />
        </ErrorBoundary>
      </AppFrame>
    </ThemeProvider>
  );
}

function AppContent(): React.JSX.Element {
  const guard = useMemo(() => new GuestNetworkGuard(), []);
  const [customServer, setCustomServer] = useState<string | null>(initialWebServerBaseUrl);
  const [serverReady, setServerReady] = useState<boolean>(Platform.OS === 'web');

  // 原生端从安全/本地存储恢复自选服务器；Web 端已在模块加载时同步读取。
  useEffect(() => {
    if (Platform.OS === 'web') {
      setRuntimeBaseUrl(initialWebServerBaseUrl);
      return;
    }
    let cancelled = false;
    void loadStoredServerUrl().then((url) => {
      if (cancelled) return;
      setRuntimeBaseUrl(url);
      setCustomServer(url);
      setServerReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const changeServer = useCallback(async (rawUrl: string | null): Promise<void> => {
    let next: string | null = null;
    if (rawUrl) {
      const checked = normalizeServerUrl(rawUrl);
      if (!checked.ok) {
        throw new Error(checked.message);
      }
      next = checked.url;
    }
    await saveStoredServerUrl(next);
    setRuntimeBaseUrl(next);
    setCustomServer(next);
  }, []);

  // 微信登录依赖 Web 当前站点同源；切换到自托管服务器时停用，避免把授权请求发错地方。
  const wechatApi = useMemo(() => (customServer ? undefined : createWeChatApi()), [customServer]);
  const provider = useMemo(
    () => buildAuthProvider({ baseUrl: clientBaseUrl(), guard, wechatApi }),
    [guard, wechatApi, customServer]
  );
  const initialWeChatCallback = useMemo(
    () => (Platform.OS === 'web' ? takePendingWeChatCallback() : null),
    []
  );
  const [wechatState, setWechatState] = useState<{ available: boolean; reason?: string }>({
    available: false
  });

  // 渲染前完成可用性判定（≤1s）；失败/超时按不可用降级，不阻塞游客入口。
  useEffect(() => {
    if (!wechatApi) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled) {
        setWechatState({ available: false, reason: 'unavailable' });
      }
    }, 1000);
    void wechatApi
      .availability()
      .then(({ data }) => {
        if (cancelled) return;
        clearTimeout(timer);
        setWechatState({ available: data.enabled, reason: data.reason });
      })
      .catch(() => {
        if (cancelled) return;
        clearTimeout(timer);
        setWechatState({ available: false, reason: 'unavailable' });
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [wechatApi]);
  const rewardsStore = useMemo(() => {
    const client = new ApiClient({ baseUrl: clientBaseUrl(), allowInsecure: clientAllowInsecure(), guard });
    return new RewardsStore({ api: new RewardsApi(client), getToken: () => provider.currentToken() });
  }, [provider, guard, customServer]);
  const checkStore = useMemo(() => {
    const client = new ApiClient({ baseUrl: clientBaseUrl(), allowInsecure: clientAllowInsecure(), guard });
    return new CheckStore({ api: new CheckApi(client), getToken: () => provider.currentToken() });
  }, [provider, guard, customServer]);
  const sportStore = useMemo(() => {
    const client = new ApiClient({ baseUrl: clientBaseUrl(), allowInsecure: clientAllowInsecure(), guard });
    return new SportStore({ api: new SportApi(client), getToken: () => provider.currentToken() });
  }, [provider, guard, customServer]);
  const syncEngine = useMemo(() => {
    const client = new ApiClient({ baseUrl: clientBaseUrl(), allowInsecure: clientAllowInsecure(), guard });
    return new SyncEngine({
      client: new SyncClient(client),
      queue: new SyncQueue(),
      getToken: () => provider.currentToken(),
      onUnauthorized: () => {
        void provider.logout();
      }
    });
  }, [provider, guard, customServer]);

  if (!serverReady) {
    return (
      <View style={styles.loading}>
        <BrandMark size={44} />
        <UIText variant="h2" style={{ marginTop: 14 }}>
          正在恢复登录态
        </UIText>
        <UIText variant="small" tone="muted" style={{ marginTop: 8 }}>
          读取本机服务器配置…
        </UIText>
      </View>
    );
  }
  return (
    <AppRoot
      key={customServer ?? 'official'}
      provider={provider}
      rewardsStore={rewardsStore}
      checkStore={checkStore}
      sportStore={sportStore}
      syncEngine={syncEngine}
      wechat={
        wechatApi
          ? {
              available: wechatState.available,
              reason: wechatState.reason,
              onLogin: () => {
                void provider.beginWeChatLogin();
              }
            }
          : undefined
      }
      initialWeChatCallback={initialWeChatCallback}
      serverBaseUrl={clientBaseUrl()}
      officialServerBaseUrl={officialClientBaseUrl()}
      isCustomServer={customServer !== null}
      onServerChange={changeServer}
    />
  );
}

const styles = {
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F6F2EA'
  } as const
};
