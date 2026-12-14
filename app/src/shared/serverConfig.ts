import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

/**
 * 自选服务器地址的本地持久化。
 *
 * - 只保存用户显式选择的「自托管服务器」；null 表示使用官方/同源地址。
 * - Web 端 AsyncStorage 落到 localStorage，可同步读取，避免首屏闪动。
 * - 地址在进入 API 前还会经过 client.ts 的 HTTPS 校验；这里只做输入层校验。
 */
export const SERVER_BASE_URL_KEY = 'check.server.baseUrl.v1';

export type ServerUrlCheck = { ok: true; url: string } | { ok: false; message: string };

const LOCAL_HTTP =
  /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?(\/.*)?$/i;

export function normalizeServerUrl(raw: string): ServerUrlCheck {
  const value = raw.trim().replace(/\/+$/, '');
  if (!value) {
    return { ok: false, message: '请输入服务器地址' };
  }
  if (/[\s?#]/.test(value)) {
    return { ok: false, message: '服务器地址不能包含空格、查询参数或锚点' };
  }
  if (!/^https?:\/\//i.test(value)) {
    return { ok: false, message: '服务器地址需以 https:// 开头' };
  }
  const match = value.match(/^https?:\/\/([^/]+)(\/.*)?$/i);
  if (!match || !match[1] || !/^[a-z0-9.\-:[\]]+$/i.test(match[1])) {
    return { ok: false, message: '服务器地址格式不正确' };
  }
  if (value.toLowerCase().startsWith('http://') && !LOCAL_HTTP.test(value)) {
    return { ok: false, message: '公网服务器请使用 https://；http 仅支持本机或局域网地址' };
  }
  return { ok: true, url: value };
}

/** Web 首屏可同步读取；原生端返回 null，由 loadStoredServerUrl 异步读取。 */
export function readStoredServerUrlSync(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(SERVER_BASE_URL_KEY);
    if (!raw) return null;
    const checked = normalizeServerUrl(raw);
    return checked.ok ? checked.url : null;
  } catch {
    return null;
  }
}

export async function loadStoredServerUrl(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(SERVER_BASE_URL_KEY);
    if (!raw) return null;
    const checked = normalizeServerUrl(raw);
    return checked.ok ? checked.url : null;
  } catch {
    return null;
  }
}

export async function saveStoredServerUrl(url: string | null): Promise<void> {
  if (url) {
    await AsyncStorage.setItem(SERVER_BASE_URL_KEY, url);
  } else {
    await AsyncStorage.removeItem(SERVER_BASE_URL_KEY);
  }
}
