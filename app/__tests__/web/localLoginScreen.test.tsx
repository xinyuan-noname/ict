/**
 * @jest-environment jsdom
 */
import { TextDecoder, TextEncoder } from 'util';
import React from 'react';
import { LoginScreen } from '../../src/screens/LoginScreen';

// jsdom 缺少 TextEncoder/TextDecoder；react-dom/server 需在 polyfill 之后加载。
(globalThis as unknown as { TextEncoder: unknown }).TextEncoder = TextEncoder;
(globalThis as unknown as { TextDecoder: unknown }).TextDecoder = TextDecoder;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { renderToString } = require('react-dom/server') as typeof import('react-dom/server');

const localAuth = {
  onLogin: async () => undefined,
  onRegister: async () => undefined
};

describe('登录页 · 自托管本机账号入口', () => {
  test('默认仍保留华为账号 + 游客入口，并展示本机账号切换', () => {
    const html = renderToString(
      <LoginScreen
        loading={false}
        onLogin={() => undefined}
        onGuest={() => undefined}
        localAuth={localAuth}
        serverBaseUrl="https://self.example"
        onServerChange={async () => undefined}
      />
    );
    expect(html).toContain('华为账号登录');
    expect(html).toContain('游客进入预览');
    expect(html).toContain('本机账号');
    expect(html).toContain('当前服务器');
    expect(html).toContain('self.example');
    expect(html).not.toContain('注册并登录');
  });

  test('本机账号模式不显示华为按钮，显示用户名 / 密码与注册登录', () => {
    const html = renderToString(
      <LoginScreen
        loading={false}
        onLogin={() => undefined}
        onGuest={() => undefined}
        localAuth={localAuth}
        initialMode="local"
        serverBaseUrl="https://self.example"
        onServerChange={async () => undefined}
      />
    );
    expect(html).toContain('本机账号登录');
    expect(html).toContain('注册并登录');
    expect(html).toContain('账号保存在当前服务器');
    expect(html).toContain('游客进入预览');
    expect(html).not.toContain('华为账号登录');
  });

  test('Web 默认华为模式禁用时，提示引导到本机账号或游客', () => {
    const html = renderToString(
      <LoginScreen
        loading={false}
        onLogin={() => undefined}
        onGuest={() => undefined}
        localAuth={localAuth}
        loginDisabled
        loginHint="网页版暂不支持华为账号登录，请使用本机账号或游客进入"
      />
    );
    expect(html).toContain('华为账号登录');
    expect(html).toContain('本机账号');
    expect(html).toContain('网页版暂不支持华为账号登录');
    expect(html).toContain('游客进入预览');
  });
});
