import React, { createContext, useContext, useMemo } from 'react';
import type { TextStyle, ViewStyle } from 'react-native';

/**
 * check 设计系统 —— 单一主题源。
 *
 * 规则：
 * 1. 页面不写死颜色、字号、圆角，统一从 theme / ui 组件取；
 * 2. 新增清单只需在 checklistRegistry 里登记 accent 键，并从 featurePalette 取色；
 * 3. 需要接入深色模式时，在这里扩展 AppTheme 并给 ThemeProvider 传入新主题即可。
 *
 * 视觉方向：「朱砂索引 · 青墨刻度」—— 暖象牙纸底 + 暖白卡片 + 墨色文字。
 * 朱砂（brand）只做品牌印记 / 主 CTA / 选中与提醒；
 * 青墨（accent）做进度、数据、完成与功能强调，两者不混用。
 */

export type FeatureKey = 'water' | 'medication' | 'sport' | 'expense' | 'english' | 'custom';

export interface FeaturePalette {
  /** 主色：图表、进度、图标 */
  main: string;
  /** 深色：大数字、强调文本 */
  deep: string;
  /** 浅底：图标底、选中底 */
  tint: string;
  /** 页面柔光：卡片背景 */
  wash: string;
  /** 语义名称 */
  label: string;
}

export const featurePalette: Record<FeatureKey, FeaturePalette> = {
  water: { main: '#2F80ED', deep: '#1B5FCC', tint: '#EAF2FF', wash: '#F4F8FF', label: '喝水' },
  medication: { main: '#1F9D63', deep: '#147A4B', tint: '#E8F7F0', wash: '#F3FBF7', label: '服药' },
  sport: { main: '#E8842C', deep: '#C56514', tint: '#FFF2E6', wash: '#FFF9F3', label: '运动' },
  expense: { main: '#B7791F', deep: '#8A5A12', tint: '#FFF5DB', wash: '#FFFBF0', label: '花销' },
  english: { main: '#6C5CE7', deep: '#5142C8', tint: '#EFEDFF', wash: '#F7F5FF', label: '英语' },
  custom: { main: '#0B7A7C', deep: '#075B5D', tint: '#E4F3F1', wash: '#F2F9F8', label: '自定义' }
};

export const palette = {
  /** 朱砂：品牌印记 / 主 CTA / 选中与提醒 */
  brand: '#C7000B',
  brandDeep: '#980008',
  brandTint: '#FAEDEC',
  /** 页面柔光用的极淡朱砂圆晕 */
  brandHalo: 'rgba(199, 0, 11, 0.06)',
  /** 青墨：进度、数据、完成与功能强调 */
  accent: '#0B7A7C',
  accentDeep: '#075B5D',
  accentTint: '#E4F3F1',
  accentWash: '#F2F9F8',
  /** 页面柔光用的极淡青墨圆晕 */
  accentHalo: 'rgba(11, 122, 124, 0.07)',
  ink: '#1E1A16',
  inkSoft: '#3E372F',
  muted: '#70695F',
  faint: '#766D5F',
  line: '#EAE3D8',
  /** 更轻的分隔线：卡片内部、轨道描边 */
  lineSoft: '#F1EBE1',
  canvas: '#F6F2EA',
  canvasDeep: '#EFE9DE',
  surface: '#FFFDF9',
  surfaceAlt: '#F8F4EC',
  success: '#1F7A4D',
  successTint: '#E6F2EA',
  warning: '#A15C00',
  warningTint: '#FBF0DC',
  danger: '#C7000B',
  dangerTint: '#FAEDEC',
  night: '#1B1714',
  nightSoft: '#26211C',
  nightLine: 'rgba(255, 248, 236, 0.12)',
  nightText: '#FBF7F0',
  nightMuted: 'rgba(251, 247, 240, 0.62)',
  /** 抽屉 / 弹层遮罩 */
  scrim: 'rgba(27, 23, 20, 0.46)',
  white: '#FFFFFF',
  black: '#000000'
} as const;

export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40
} as const;

export const radius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  pill: 999,
  /** 卡片默认圆角 */
  card: 22,
  /** 主按钮 / 控件圆角 */
  control: 16,
  /** 小号控件圆角 */
  controlSmall: 14,
  /** 底部抽屉顶部圆角 */
  sheet: 30
} as const;

export const type = {
  display: { fontSize: 34, lineHeight: 42, fontWeight: '800', letterSpacing: -0.8 },
  h1: { fontSize: 26, lineHeight: 33, fontWeight: '700', letterSpacing: -0.4 },
  h2: { fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.2 },
  title: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 23, fontWeight: '400' },
  bodyStrong: { fontSize: 15, lineHeight: 23, fontWeight: '600' },
  small: { fontSize: 13, lineHeight: 20, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 17, fontWeight: '500' },
  label: { fontSize: 11, lineHeight: 15, fontWeight: '700', letterSpacing: 1.2 },
  metric: { fontSize: 32, lineHeight: 37, fontWeight: '800', letterSpacing: -0.6 }
} satisfies Record<string, TextStyle>;

export const shadow = {
  card: {
    shadowColor: '#5B4630',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2
  } satisfies ViewStyle,
  float: {
    shadowColor: '#4A3826',
    shadowOpacity: 0.12,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8
  } satisfies ViewStyle,
  phone: {
    shadowColor: '#2A1F14',
    shadowOpacity: 0.34,
    shadowRadius: 48,
    shadowOffset: { width: 0, height: 28 },
    elevation: 22
  } satisfies ViewStyle,
  /** 分段器 active 胶囊、底部 Tab active 胶囊等小控件 */
  control: {
    shadowColor: '#5B4630',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2
  } satisfies ViewStyle
};

export interface AppTheme {
  key: 'light' | 'night';
  palette: typeof palette;
  feature: Record<FeatureKey, FeaturePalette>;
  space: typeof space;
  radius: typeof radius;
  type: typeof type;
  shadow: typeof shadow;
}

export const lightTheme: AppTheme = {
  key: 'light',
  palette,
  feature: featurePalette,
  space,
  radius,
  type,
  shadow
};

const ThemeContext = createContext<AppTheme>(lightTheme);

export function ThemeProvider({
  theme = lightTheme,
  children
}: {
  theme?: AppTheme;
  children: React.ReactNode;
}): React.JSX.Element {
  const value = useMemo(() => theme, [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): AppTheme {
  return useContext(ThemeContext);
}

// 非组件模块（纯函数、静态 StyleSheet）使用的默认主题。
export const theme = lightTheme;
