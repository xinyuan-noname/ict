import React from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle
} from 'react-native';
import { palette, radius, shadow, space, type as typography, useTheme, type FeatureKey } from './theme';

/* ------------------------------------------------------------------ */
/* 工具                                                                */
/* ------------------------------------------------------------------ */

/** 把 #RGB / #RRGGBB 换成带透明度的 rgba；其它写法（rgb()/rgba()/关键字）原样返回。 */
function withAlpha(color: string, alpha: number): string {
  const value = color.trim();
  const hex = value.startsWith('#') ? value.slice(1) : '';
  if (hex.length === 6 && /^[0-9a-fA-F]{6}$/.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (hex.length === 3 && /^[0-9a-fA-F]{3}$/.test(hex)) {
    const r = parseInt(hex.slice(0, 1).repeat(2), 16);
    const g = parseInt(hex.slice(1, 2).repeat(2), 16);
    const b = parseInt(hex.slice(2, 3).repeat(2), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return value;
}

/* ------------------------------------------------------------------ */
/* 文本                                                                */
/* ------------------------------------------------------------------ */

export type TextVariant = 'display' | 'h1' | 'h2' | 'title' | 'body' | 'bodyStrong' | 'small' | 'caption' | 'label' | 'metric';
export type TextTone =
  | 'ink'
  | 'inkSoft'
  | 'muted'
  | 'faint'
  | 'brand'
  | 'brandDeep'
  | 'accent'
  | 'accentDeep'
  | 'inverse'
  | 'success'
  | 'warning'
  | 'danger';

const toneColor: Record<TextTone, string> = {
  ink: palette.ink,
  inkSoft: palette.inkSoft,
  muted: palette.muted,
  faint: palette.faint,
  brand: palette.brand,
  brandDeep: palette.brandDeep,
  accent: palette.accent,
  accentDeep: palette.accentDeep,
  inverse: palette.white,
  success: palette.success,
  warning: palette.warning,
  danger: palette.danger
};

export interface UITextProps extends Omit<TextProps, 'style' | 'children'> {
  variant?: TextVariant;
  tone?: TextTone;
  color?: string;
  align?: TextStyle['textAlign'];
  children?: React.ReactNode;
  style?: StyleProp<TextStyle>;
}

export function UIText({
  variant = 'body',
  tone = 'ink',
  color,
  align,
  style,
  children,
  ...rest
}: UITextProps): React.JSX.Element {
  return (
    <Text
      {...rest}
      style={[typography[variant] as TextStyle, { color: color ?? toneColor[tone], textAlign: align }, style]}
    >
      {children}
    </Text>
  );
}

/* ------------------------------------------------------------------ */
/* 容器                                                                */
/* ------------------------------------------------------------------ */

export type SurfaceTone = 'card' | 'soft' | 'outline' | 'dark' | 'brand' | 'transparent';

export interface SurfaceProps {
  children?: React.ReactNode;
  tone?: SurfaceTone;
  padding?: number;
  radiusValue?: number;
  shadowed?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const surfaceStyle: Record<SurfaceTone, ViewStyle> = {
  card: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  soft: { backgroundColor: palette.surfaceAlt, borderWidth: 1, borderColor: palette.lineSoft },
  outline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: palette.line },
  dark: { backgroundColor: palette.night, borderWidth: 1, borderColor: palette.nightLine },
  brand: { backgroundColor: palette.brand, borderWidth: 1, borderColor: palette.brandDeep },
  transparent: { backgroundColor: 'transparent' }
};

export function Surface({
  children,
  tone = 'card',
  padding = 18,
  radiusValue = radius.card,
  shadowed = true,
  style,
  testID
}: SurfaceProps): React.JSX.Element {
  return (
    <View
      testID={testID}
      style={[
        surfaceStyle[tone],
        { padding, borderRadius: radiusValue },
        tone === 'card' && shadowed ? shadow.card : null,
        style
      ]}
    >
      {children}
    </View>
  );
}

export function PageScroll({
  children,
  style,
  contentStyle,
  testID
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}): React.JSX.Element {
  return (
    <ScrollView
      testID={testID}
      style={[styles.pageScroll, style]}
      contentContainerStyle={[styles.pageScrollContent, contentStyle]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }): React.JSX.Element {
  return <View style={[styles.divider, style]} />;
}

/* ------------------------------------------------------------------ */
/* 品牌与图标                                                          */
/* ------------------------------------------------------------------ */

export function BrandMark({
  size = 34,
  accent = palette.brand,
  glyph = '✓'
}: {
  size?: number;
  accent?: string;
  glyph?: string;
}): React.JSX.Element {
  const inset = Math.max(2, Math.round(size * 0.09));
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: accent,
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: inset,
          left: inset,
          right: inset,
          bottom: inset,
          borderRadius: Math.max(0, size * 0.3 - inset),
          borderWidth: 1,
          borderColor: 'rgba(255, 255, 255, 0.28)'
        }}
      />
      <Text style={{ color: palette.white, fontSize: size * 0.5, fontWeight: '800', marginTop: -1 }}>{glyph}</Text>
    </View>
  );
}

export function IconBadge({
  icon,
  accent = palette.brand,
  size = 42,
  variant = 'tint',
  rounded = true
}: {
  icon: string;
  accent?: string;
  size?: number;
  variant?: 'tint' | 'solid' | 'outline';
  rounded?: boolean;
}): React.JSX.Element {
  const solid = variant === 'solid';
  const background = solid ? accent : variant === 'outline' ? 'transparent' : withAlpha(accent, 0.12);
  const border = solid ? accent : variant === 'outline' ? withAlpha(accent, 0.42) : withAlpha(accent, 0.2);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: rounded ? size * 0.32 : size / 2,
        backgroundColor: background,
        borderWidth: 1,
        borderColor: border,
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <Text
        style={{
          fontSize: size * 0.44,
          lineHeight: size * 0.56,
          color: solid ? palette.white : accent,
          fontWeight: '700'
        }}
      >
        {icon}
      </Text>
    </View>
  );
}

export function Pill({
  label,
  accent = palette.brand,
  tone = 'tint',
  icon,
  dot = false,
  style
}: {
  label: string;
  accent?: string;
  tone?: 'tint' | 'solid' | 'outline';
  icon?: string;
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const solid = tone === 'solid';
  const background = solid ? accent : tone === 'outline' ? 'transparent' : withAlpha(accent, 0.12);
  const border = solid ? accent : tone === 'outline' ? withAlpha(accent, 0.4) : withAlpha(accent, 0.2);
  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: background,
          borderColor: border
        },
        style
      ]}
    >
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: solid ? palette.white : accent }} /> : null}
      {icon ? <Text style={{ fontSize: 12, color: solid ? palette.white : accent }}>{icon}</Text> : null}
      <Text style={{ fontSize: 12, lineHeight: 17, fontWeight: '700', letterSpacing: 0.2, color: solid ? palette.white : accent }}>
        {label}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* 按钮                                                                */
/* ------------------------------------------------------------------ */

export type AppButtonVariant = 'primary' | 'secondary' | 'ghost' | 'soft' | 'dark';
export type AppButtonSize = 'sm' | 'md' | 'lg';

export interface AppButtonProps {
  label: string;
  onPress?: () => void;
  variant?: AppButtonVariant;
  accent?: string;
  icon?: string;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: AppButtonSize;
  testID?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  accent = palette.brand,
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  size = 'md',
  testID,
  accessibilityLabel,
  style
}: AppButtonProps): React.JSX.Element {
  const blocked = disabled || loading;
  const heights = { sm: 36, md: 48, lg: 52 } as const;
  const labelSizes = { sm: 13, md: 15, lg: 16 } as const;
  const iconSizes = { sm: 14, md: 16, lg: 18 } as const;
  const paletteByVariant: Record<AppButtonVariant, { bg: string; fg: string; border: string }> = {
    primary: { bg: accent, fg: palette.white, border: accent },
    secondary: { bg: palette.surface, fg: accent, border: withAlpha(accent, 0.4) },
    ghost: { bg: 'transparent', fg: accent, border: 'transparent' },
    soft: { bg: withAlpha(accent, 0.1), fg: accent, border: withAlpha(accent, 0.16) },
    dark: { bg: palette.night, fg: palette.white, border: palette.night }
  };
  const color = paletteByVariant[variant];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: blocked }}
      disabled={blocked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: heights[size],
          paddingHorizontal: size === 'sm' ? 14 : 18,
          borderRadius: size === 'sm' ? radius.controlSmall : radius.control,
          backgroundColor: color.bg,
          borderColor: color.border,
          opacity: blocked ? 0.45 : pressed ? 0.88 : 1,
          transform: [{ scale: pressed && !blocked ? 0.98 : 1 }],
          alignSelf: fullWidth ? 'stretch' : 'center'
        },
        style
      ]}
    >
      {loading ? (
        <ActivityIndicator color={color.fg} size="small" />
      ) : (
        <>
          {icon ? <Text style={{ fontSize: iconSizes[size], color: color.fg }}>{icon}</Text> : null}
          <Text style={{ fontSize: labelSizes[size], fontWeight: '700', letterSpacing: 0.2, color: color.fg }}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* 分段器                                                              */
/* ------------------------------------------------------------------ */

export interface SegmentOption<K extends string> {
  key: K;
  label: string;
  icon?: string;
}

export function Segmented<K extends string>({
  options,
  value,
  onChange,
  accent = palette.brand,
  compact = false,
  style
}: {
  options: readonly SegmentOption<K>[];
  value: K;
  onChange: (key: K) => void;
  accent?: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  return (
    <View style={[styles.segmentTrack, compact && styles.segmentTrackCompact, style]}>
      {options.map((option) => {
        const active = option.key === value;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.key)}
            style={({ pressed }) => [
              styles.segmentItem,
              compact && styles.segmentItemCompact,
              active && styles.segmentItemActive,
              pressed && styles.pressablePressed
            ]}
          >
            {option.icon ? (
              <Text style={{ fontSize: compact ? 12 : 13, color: active ? accent : palette.muted }}>{option.icon}</Text>
            ) : null}
            <Text
              style={{
                fontSize: compact ? 12 : 13,
                fontWeight: active ? '700' : '500',
                color: active ? accent : palette.muted
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* 标题与指标                                                          */
/* ------------------------------------------------------------------ */

export function SectionHeader({
  eyebrow,
  title,
  caption,
  actionLabel,
  onAction,
  accent = palette.brand,
  actionTestID,
  style
}: {
  eyebrow?: string;
  title: string;
  caption?: string;
  actionLabel?: string;
  onAction?: () => void;
  accent?: string;
  actionTestID?: string;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={styles.sectionHeaderText}>
        {eyebrow ? (
          <View style={styles.sectionIndexRow}>
            <View style={[styles.sectionIndex, { backgroundColor: accent }]} />
            <UIText variant="label" color={accent}>
              {eyebrow}
            </UIText>
          </View>
        ) : null}
        <View style={styles.sectionTitleRow}>
          {!eyebrow ? <View style={[styles.sectionTitleIndex, { backgroundColor: accent }]} /> : null}
          <UIText variant="h2" style={styles.sectionTitle}>
            {title}
          </UIText>
        </View>
        {caption ? (
          <UIText variant="small" tone="muted" style={{ marginTop: 4 }}>
            {caption}
          </UIText>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable
          testID={actionTestID}
          accessibilityRole="button"
          onPress={onAction}
          hitSlop={8}
          style={styles.sectionAction}
        >
          <Text style={{ fontSize: 13, fontWeight: '700', color: accent }}>{actionLabel}</Text>
          <Text style={{ fontSize: 15, color: accent, marginTop: -1 }}>›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function StatTile({
  value,
  label,
  unit,
  accent = palette.ink,
  icon,
  style
}: {
  value: string | number;
  label: string;
  unit?: string;
  accent?: string;
  icon?: string;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  return (
    <View style={[styles.statTile, style]}>
      {icon ? <Text style={{ fontSize: 14, marginBottom: 5 }}>{icon}</Text> : null}
      <View style={styles.statValueRow}>
        <Text style={{ fontSize: 24, lineHeight: 29, fontWeight: '800', letterSpacing: -0.4, color: accent }} numberOfLines={1}>
          {value}
        </Text>
        {unit ? <Text style={{ fontSize: 12, color: palette.muted, fontWeight: '600' }}>{unit}</Text> : null}
      </View>
      <Text style={{ fontSize: 12, lineHeight: 17, color: palette.muted, fontWeight: '500', marginTop: 3 }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function ProgressBar({
  ratio,
  color = palette.brand,
  trackColor = palette.line,
  height = 8,
  style
}: {
  ratio: number;
  color?: string;
  trackColor?: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const value = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: trackColor, overflow: 'hidden' }, style]}>
      <View style={{ width: `${Math.round(value * 100)}%`, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* 空态 / 列表行 / 头像                                                */
/* ------------------------------------------------------------------ */

export function EmptyState({
  icon = '✦',
  title,
  message,
  actionLabel,
  onAction,
  accent = palette.brand,
  style
}: {
  icon?: string;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  accent?: string;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  return (
    <View style={[styles.empty, style]}>
      <IconBadge icon={icon} accent={accent} size={56} />
      <UIText variant="title" align="center" style={{ marginTop: 14 }}>
        {title}
      </UIText>
      {message ? (
        <UIText variant="small" tone="muted" align="center" style={{ marginTop: 6 }}>
          {message}
        </UIText>
      ) : null}
      {actionLabel && onAction ? (
        <AppButton label={actionLabel} onPress={onAction} variant="soft" accent={accent} size="sm" style={{ marginTop: 16 }} />
      ) : null}
    </View>
  );
}

export function ListRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
  accent = palette.brand,
  right,
  last = false,
  testID,
  accessibilityLabel
}: {
  icon?: string;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  accent?: string;
  right?: React.ReactNode;
  last?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}): React.JSX.Element {
  const content = (
    <>
      {icon ? <IconBadge icon={icon} accent={accent} size={36} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <UIText variant="bodyStrong" numberOfLines={1}>
          {title}
        </UIText>
        {subtitle ? (
          <UIText variant="caption" tone="muted" numberOfLines={1} style={{ marginTop: 2 }}>
            {subtitle}
          </UIText>
        ) : null}
      </View>
      {value ? (
        <UIText variant="small" tone="muted" numberOfLines={1}>
          {value}
        </UIText>
      ) : null}
      {right}
    </>
  );
  return onPress ? (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, !last && styles.listRowBorder, pressed && styles.pressablePressed]}
    >
      {content}
    </Pressable>
  ) : (
    <View testID={testID} style={[styles.listRow, !last && styles.listRowBorder]}>
      {content}
    </View>
  );
}

export function AppAvatar({
  uri,
  name,
  size = 44,
  accent = palette.brand,
  ring = false
}: {
  uri?: string | null;
  name?: string | null;
  size?: number;
  accent?: string;
  ring?: boolean;
}): React.JSX.Element {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [uri]);
  const initial = (name ?? '').trim().slice(0, 1) || '华';
  const outer = size + (ring ? 8 : 0);
  const imageStyle: StyleProp<ImageStyle> = {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: withAlpha(accent, 0.12)
  };
  return (
    <View
      style={{
        width: outer,
        height: outer,
        borderRadius: outer / 2,
        borderWidth: ring ? 2 : 0,
        borderColor: ring ? withAlpha(accent, 0.55) : 'transparent',
        padding: ring ? 2 : 0,
        backgroundColor: ring ? palette.surface : 'transparent',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      {uri && !failed ? (
        <Image source={{ uri }} style={imageStyle} onError={() => setFailed(true)} />
      ) : (
        <View style={[imageStyle, styles.avatarCenter, { backgroundColor: accent }]}>
          <Text style={{ color: palette.white, fontSize: size * 0.38, fontWeight: '800' }}>{initial}</Text>
        </View>
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* 底部抽屉                                                            */
/* ------------------------------------------------------------------ */

export function Sheet({
  visible,
  onClose,
  title,
  children,
  footer,
  maxWidth = 480
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: number;
}): React.JSX.Element {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        // 键盘弹出时，返回键先收键盘，避免误关整个表单。
        if (Keyboard.isVisible()) {
          Keyboard.dismiss();
          return;
        }
        onClose();
      }}
    >
      <Pressable style={styles.sheetMask} onPress={onClose}>
        <Pressable style={[styles.sheetCard, { maxWidth }]} onPress={(event) => event.stopPropagation()}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHead}>
            <UIText variant="h2" style={styles.sheetTitle}>
              {title}
            </UIText>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} style={styles.sheetClose}>
              <Text style={styles.sheetCloseGlyph}>✕</Text>
            </Pressable>
          </View>
          <ScrollView
            style={styles.sheetBody}
            contentContainerStyle={styles.sheetBodyContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function HeaderBar({
  title,
  subtitle,
  onBack,
  right,
  accent = palette.brand
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  accent?: string;
}): React.JSX.Element {
  return (
    <View style={styles.headerBar}>
      <View style={styles.headerSide}>
        {onBack ? (
          <Pressable accessibilityRole="button" onPress={onBack} hitSlop={10} style={styles.backButton}>
            <Text style={styles.backGlyph}>‹</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.headerTitle}>
        <UIText variant="title">{title}</UIText>
        {subtitle ? (
          <UIText variant="caption" color={accent} style={{ marginTop: 2 }}>
            {subtitle}
          </UIText>
        ) : null}
      </View>
      <View style={[styles.headerSide, styles.headerSideRight]}>{right}</View>
    </View>
  );
}

export function FeatureDot({ feature }: { feature: FeatureKey }): React.JSX.Element {
  const { feature: colors } = useTheme();
  const color = colors[feature];
  return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.main }} />;
}

const styles = StyleSheet.create({
  pageScroll: { flex: 1, minHeight: 0 },
  pageScrollContent: { paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: 48 },
  divider: { height: 1, backgroundColor: palette.line },
  pressablePressed: { opacity: 0.72 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: palette.canvasDeep,
    borderRadius: radius.controlSmall,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 4,
    gap: 2
  },
  segmentTrackCompact: { padding: 3 },
  segmentItem: {
    flex: 1,
    minHeight: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8
  },
  segmentItemActive: {
    backgroundColor: palette.surface,
    borderColor: palette.lineSoft,
    ...shadow.control
  },
  segmentItemCompact: { minHeight: 30, borderRadius: 9 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: space.md,
    gap: 12
  },
  sectionHeaderText: { flex: 1, minWidth: 0 },
  sectionIndexRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  sectionIndex: { width: 3, height: 12, borderRadius: 2 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  sectionTitleIndex: { width: 3, height: 20, borderRadius: 2 },
  sectionTitle: { flexShrink: 1 },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingBottom: 2 },
  statTile: {
    flex: 1,
    minWidth: 0,
    backgroundColor: palette.surfaceAlt,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 12
  },
  statValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 2,
    minHeight: 64
  },
  listRowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line },
  avatarCenter: { alignItems: 'center', justifyContent: 'center' },
  sheetMask: {
    flex: 1,
    backgroundColor: palette.scrim,
    justifyContent: 'flex-end',
    alignItems: 'center'
  },
  sheetCard: {
    width: '100%',
    maxHeight: '88%',
    backgroundColor: palette.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderTopWidth: 1,
    borderColor: palette.line,
    paddingHorizontal: space.xl,
    paddingTop: 10,
    paddingBottom: 28,
    ...shadow.float
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.line,
    alignSelf: 'center',
    marginBottom: 12
  },
  sheetBody: { flexShrink: 1 },
  sheetBodyContent: { paddingBottom: 4 },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14
  },
  sheetTitle: { flex: 1, marginRight: 12 },
  sheetClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: palette.surfaceAlt,
    borderWidth: 1,
    borderColor: palette.line,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sheetCloseGlyph: { fontSize: 15, color: palette.inkSoft },
  sheetFooter: { marginTop: 14 },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.xl,
    paddingTop: 10,
    paddingBottom: 10
  },
  headerSide: { width: 40 },
  headerSideRight: { alignItems: 'flex-end' },
  headerTitle: { flex: 1, alignItems: 'center' },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    alignItems: 'center',
    justifyContent: 'center'
  },
  backGlyph: { fontSize: 22, color: palette.ink, marginTop: -2 }
});
