import React from 'react';
import { Platform, SafeAreaView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { BrandMark } from '../ui/primitives';
import { palette, radius, shadow } from '../ui/theme';

const FEATURES = [
  { glyph: '条', name: '一次性条目', desc: '一条目一件事，完成一次即结束', tag: '可完成', color: palette.accent },
  { glyph: '清', name: '清单拆分', desc: '12 章复习拆成笔记 / 例题 / 错题', tag: '可拆分', color: palette.accent },
  { glyph: '历', name: '日历回看', desc: '按计划日与完成日回看条目', tag: '可回看', color: palette.accent },
  { glyph: '统', name: '统计目标', desc: '身高体重饮水运动，日 / 周 / 季目标', tag: '进待办', color: palette.accent }
] as const;

/**
 * 应用外壳：
 * - 原生 / Web 窄屏：单列 App，保持移动端体验；
 * - Web 宽屏：左侧产品叙事 + 右侧手机预览，用于比赛 Demo 与评审展示。
 */
export function AppFrame({ children }: { children: React.ReactNode }): React.JSX.Element {
  const isWeb = Platform.OS === 'web';
  const { width, height } = useWindowDimensions();
  const wide = isWeb && width >= 1080;

  if (wide) {
    return <DesktopStage height={height}>{children}</DesktopStage>;
  }

  if (!isWeb) {
    return <SafeAreaView style={styles.nativeRoot}>{children}</SafeAreaView>;
  }

  return (
    <View style={styles.mobileStage}>
      <View style={styles.mobileGlow} />
      <View style={[styles.mobileCard, width >= 520 && styles.mobileCardFloating]}>{children}</View>
    </View>
  );
}

function DesktopStage({ children, height }: { children: React.ReactNode; height: number }): React.JSX.Element {
  const deviceHeight = Math.max(620, Math.min(842, height - 64));
  return (
    <View style={styles.stage}>
      <View style={styles.glowRed} />
      <View style={styles.glowBlue} />
      <View style={styles.gridLineOne} />
      <View style={styles.gridLineTwo} />

      <View style={styles.left}>
        <View style={styles.brandRow}>
          <BrandMark size={38} />
          <Text style={styles.brandName}>check</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>HUAWEI CLOUD · ICT</Text>
          </View>
        </View>

        <Text style={styles.headline}>把目标，{'\n'}变成每天都能{'\n'}完成的小事。</Text>
        <Text style={styles.lead}>
          条目、清单、日历、统计 —— 一套结构，三端同步。大目标拆成一次性条目，统计目标变成待办提醒。
        </Text>

        <View style={styles.featureList}>
          {FEATURES.map((item) => {
            const color = item.color;
            return (
              <View key={item.name} style={styles.featureRow}>
                <View style={styles.featureIcon}>
                  <Text style={[styles.featureGlyph, { color }]}>{item.glyph}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.featureName}>{item.name}</Text>
                  <Text style={styles.featureDesc} numberOfLines={1}>
                    {item.desc}
                  </Text>
                </View>
                <Text style={styles.featureTag}>{item.tag}</Text>
              </View>
            );
          })}
        </View>

        <View style={styles.techRow}>
          {['React Native', 'Go', '华为账号', '云端同步'].map((item) => (
            <View key={item} style={styles.techChip}>
              <View style={styles.techDot} />
              <Text style={styles.techText}>{item}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.deviceColumn}>
        <View style={[styles.device, { height: deviceHeight }]}>
          <View style={styles.deviceStatus}>
            <Text style={styles.deviceTime}>9:41</Text>
            <View style={styles.deviceStatusRight}>
              <Text style={styles.deviceSignal}>5G</Text>
              <View style={styles.battery}>
                <View style={styles.batteryFill} />
              </View>
            </View>
          </View>
          <View style={styles.deviceScreen}>{children}</View>
        </View>
        <View style={styles.captionRow}>
          <View style={styles.liveDot} />
          <Text style={styles.caption}>Live demo · 游客模式可完整体验</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  nativeRoot: { flex: 1, backgroundColor: palette.surface },
  mobileStage: {
    flex: 1,
    backgroundColor: palette.canvasDeep,
    alignItems: 'center',
    justifyContent: 'center'
  },
  mobileGlow: {
    position: 'absolute',
    width: 420,
    height: 420,
    borderRadius: 210,
    backgroundColor: palette.brandHalo,
    top: -200,
    right: -180
  },
  mobileCard: {
    width: '100%',
    maxWidth: 480,
    height: '100%',
    backgroundColor: palette.surface,
    overflow: 'hidden'
  },
  mobileCardFloating: {
    height: '94%',
    borderRadius: radius.xxl,
    ...shadow.float
  },
  stage: {
    flex: 1,
    backgroundColor: palette.canvas,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 64,
    paddingHorizontal: 52,
    paddingVertical: 28,
    overflow: 'hidden'
  },
  glowRed: {
    position: 'absolute',
    width: 700,
    height: 700,
    borderRadius: 350,
    backgroundColor: palette.brandHalo,
    top: -360,
    left: -260
  },
  glowBlue: {
    position: 'absolute',
    width: 640,
    height: 640,
    borderRadius: 320,
    backgroundColor: palette.accentHalo,
    bottom: -360,
    right: -220
  },
  gridLineOne: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '56%',
    width: 1,
    backgroundColor: 'rgba(30,26,22,0.045)'
  },
  gridLineTwo: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '18%',
    height: 1,
    backgroundColor: 'rgba(30,26,22,0.04)'
  },
  left: { width: 560, maxWidth: '52%', zIndex: 2 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandName: { fontSize: 30, fontWeight: '800', color: palette.ink, letterSpacing: 0.2 },
  badge: {
    marginLeft: 6,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  badgeText: { fontSize: 10, fontWeight: '700', letterSpacing: 1, color: palette.muted },
  headline: {
    fontSize: 46,
    lineHeight: 56,
    fontWeight: '800',
    letterSpacing: -1.4,
    color: palette.ink,
    marginTop: 38
  },
  lead: {
    marginTop: 18,
    maxWidth: 470,
    fontSize: 14,
    lineHeight: 23,
    color: palette.muted
  },
  featureList: { marginTop: 30, gap: 10 },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    ...shadow.card
  },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: palette.accentTint,
    backgroundColor: palette.accentTint,
    alignItems: 'center',
    justifyContent: 'center'
  },
  featureGlyph: { fontSize: 18, fontWeight: '800' },
  featureName: { fontSize: 15, fontWeight: '700', color: palette.ink },
  featureDesc: { fontSize: 12, color: palette.muted, marginTop: 2 },
  featureTag: { fontSize: 11, fontWeight: '700', color: palette.accent },
  techRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 28 },
  techChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  techDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: palette.accent },
  techText: { fontSize: 11, color: palette.muted, fontWeight: '600' },
  deviceColumn: { alignItems: 'center', zIndex: 3 },
  device: {
    width: 400,
    borderRadius: 44,
    backgroundColor: '#0A0C10',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
    paddingHorizontal: 9,
    paddingBottom: 9,
    ...shadow.phone
  },
  deviceStatus: {
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12
  },
  deviceTime: { fontSize: 11, fontWeight: '700', color: palette.white },
  deviceStatusRight: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  deviceSignal: { fontSize: 9, fontWeight: '700', color: palette.white },
  battery: {
    width: 18,
    height: 9,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    padding: 1.2
  },
  batteryFill: { width: '72%', height: '100%', borderRadius: 1.5, backgroundColor: palette.white },
  deviceScreen: {
    flex: 1,
    borderRadius: 35,
    overflow: 'hidden',
    backgroundColor: palette.surface
  },
  captionRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.accent },
  caption: { fontSize: 11, color: palette.muted, letterSpacing: 0.2 }
});
