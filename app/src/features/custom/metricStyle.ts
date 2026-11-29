import type { CustomPlanMetric } from '../../model/customPlan';
import { featurePalette, type FeaturePalette } from '../../ui/theme';

/** 四种清单模板沿用内置清单的视觉语言：喝水蓝、花销金、服药绿、运动橙。 */
export function metricPalette(metric?: CustomPlanMetric): FeaturePalette {
  switch (metric) {
    case 'limit':
      return featurePalette.expense;
    case 'completion':
      return featurePalette.medication;
    case 'multi':
      return featurePalette.sport;
    case 'exceed':
      return featurePalette.water;
    default:
      return featurePalette.custom;
  }
}

export function metricIcon(metric?: CustomPlanMetric): string {
  return metric === 'limit' ? '🧾' : metric === 'completion' ? '✅' : metric === 'multi' ? '🔀' : '📈';
}
