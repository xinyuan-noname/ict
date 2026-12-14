import { ApiError } from '../src/api/client';
import type { AuthApi } from '../src/api/authApi';
import { AuthProvider } from '../src/auth/AuthProvider';
import type { AuthProviderStrategy } from '../src/auth/providers/types';
import { GuestNetworkGuard } from '../src/guest/GuestNetworkGuard';
import { GuestStore } from '../src/guest/GuestStore';
import { MemoryGuestStorage } from '../src/guest/GuestStorage';
import { AUTH_METHOD_KEY, MemoryVault, SESSION_KEY } from '../src/native/SecureVault';

function makeApi(): jest.Mocked<AuthApi> {
  return {
    login: jest.fn(),
    validate: jest.fn(),
    logout: jest.fn(),
    me: jest.fn(),
    health: jest.fn(),
    localAvailability: jest.fn(),
    localLogin: jest.fn(),
    localRegister: jest.fn()
  } as unknown as jest.Mocked<AuthApi>;
}

function makeStrategy(): jest.Mocked<AuthProviderStrategy> {
  return { platform: 'android', requestAuthCode: jest.fn() } as unknown as jest.Mocked<AuthProviderStrategy>;
}

function build(api: jest.Mocked<AuthApi>, vault: MemoryVault): AuthProvider {
  return new AuthProvider({ api, vault, provider: makeStrategy(), clientVersion: '1.1.0' });
}

const result = (userId: string, displayName: string) => ({
  data: {
    sessionToken: 's1_local_token',
    expiresAt: '2030-01-01T00:00:00Z',
    user: { userId, displayName },
    firstLogin: true,
    traceId: 'trace-local'
  },
  traceId: 'trace-local'
});

describe('AuthProvider 本机账号（自托管）', () => {
  it('本机账号登录成功：写凭证、记录登录方式、不经过华为策略', async () => {
    const api = makeApi();
    const vault = new MemoryVault();
    const provider = build(api, vault);
    api.localLogin.mockResolvedValue(result('local_u1', 'alice'));

    await provider.bootstrap();
    await provider.loginLocal('alice', 'password-123');

    expect(api.localLogin).toHaveBeenCalledWith(
      expect.objectContaining({ username: 'alice', password: 'password-123' })
    );
    expect(api.login).not.toHaveBeenCalled();
    expect(provider.getSnapshot().state).toBe('authenticated');
    expect(provider.getSnapshot().user?.displayName).toBe('alice');
    expect(provider.getSnapshot().method).toBe('local');
    expect(provider.currentToken()).toBe('s1_local_token');
    expect(await vault.get(SESSION_KEY)).toBe('s1_local_token');
    expect(await vault.get(AUTH_METHOD_KEY)).toBe('local');
  });

  it('注册本机账号成功并进入认证态', async () => {
    const api = makeApi();
    const vault = new MemoryVault();
    const provider = build(api, vault);
    api.localRegister.mockResolvedValue(result('local_u2', '小闪'));

    await provider.bootstrap();
    await provider.registerLocal('小闪', 'password-123');

    expect(api.localRegister).toHaveBeenCalledWith(
      expect.objectContaining({ username: '小闪', password: 'password-123' })
    );
    expect(provider.getSnapshot().state).toBe('authenticated');
    expect(provider.getSnapshot().method).toBe('local');
    expect(await vault.get(SESSION_KEY)).toBe('s1_local_token');
  });

  it('密码错误时保持未登录，抛出错误供登录页展示', async () => {
    const api = makeApi();
    const vault = new MemoryVault();
    const provider = build(api, vault);
    api.localLogin.mockRejectedValue(new ApiError(400, 'AUTH_006', 'trace-bad'));

    await provider.bootstrap();
    await expect(provider.loginLocal('alice', 'wrong-pass')).rejects.toBeInstanceOf(ApiError);
    expect(provider.getSnapshot().state).toBe('anonymous');
    expect(provider.getSnapshot().lastError?.code).toBe('AUTH_006');
    expect(provider.currentToken()).toBeNull();
    expect(await vault.get(SESSION_KEY)).toBeNull();
  });

  it('冷启动恢复后仍能识别本机登录方式', async () => {
    const api = makeApi();
    const vault = new MemoryVault();
    await vault.set(SESSION_KEY, 's1_local_token');
    await vault.set(AUTH_METHOD_KEY, 'local');
    api.validate.mockResolvedValue({
      data: {
        valid: true,
        user: { userId: 'local_u1', displayName: 'alice' },
        expiresAt: '2030-01-01T00:00:00Z',
        traceId: 'trace-validate'
      },
      traceId: 'trace-validate'
    });
    const provider = build(api, vault);
    await provider.bootstrap();
    expect(provider.getSnapshot().state).toBe('authenticated');
    expect(provider.getSnapshot().method).toBe('local');
  });

  it('退出登录清理方式标记，避免下次误显示旧账号类型', async () => {
    const api = makeApi();
    const vault = new MemoryVault();
    const provider = build(api, vault);
    api.localLogin.mockResolvedValue(result('local_u1', 'alice'));
    api.logout.mockResolvedValue({ data: { success: true, traceId: 't' }, traceId: 't' });
    await provider.bootstrap();
    await provider.loginLocal('alice', 'password-123');
    await provider.logout();
    expect(provider.getSnapshot().state).toBe('anonymous');
    expect(await vault.get(AUTH_METHOD_KEY)).toBeNull();
    expect(await vault.get(SESSION_KEY)).toBeNull();
  });
});

describe('游客切换账号入口', () => {
  it('returnToLogin 保留游客档案并可再次进入同一 guestId', async () => {
    const api = makeApi();
    const vault = new MemoryVault();
    const guard = new GuestNetworkGuard();
    const guestStore = new GuestStore({ storage: new MemoryGuestStorage() });
    const provider = new AuthProvider({
      api,
      vault,
      provider: makeStrategy(),
      clientVersion: '1.2.0',
      guestStore,
      networkGuard: guard
    });
    await provider.bootstrap();
    await provider.enterGuest();
    const guestId = provider.getSnapshot().user?.userId;
    expect(provider.getSnapshot().state).toBe('guest');
    await provider.returnToLogin();
    expect(provider.getSnapshot().state).toBe('anonymous');
    expect(guard.allowOutbound()).toBe(true);
    const stored = await guestStore.load();
    expect(stored.kind).toBe('profile');
    await provider.enterGuest();
    expect(provider.getSnapshot().user?.userId).toBe(guestId);
  });
});
