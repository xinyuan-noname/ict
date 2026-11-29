package service

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"ict/server/internal/domain"
)

var limitAmountPattern = regexp.MustCompile(`(\d+)\s*元`)

// applyMetricShape 按二级类型重写 series 结构：
// - 超过型：累计阶段
// - 限额型：一条额度上限
// - 单一完成型：多条一次性事项
// - 多形式完成型：至少两种形式
func applyMetricShape(plan *domain.GeneratedPlan, metric, need string) {
	if plan == nil {
		return
	}
	switch strings.ToLower(strings.TrimSpace(metric)) {
	case "completion":
		shapeCompletion(plan)
	case "limit":
		shapeLimit(plan, need)
	case "multi":
		shapeMulti(plan)
	}
}

func shapeCompletion(plan *domain.GeneratedPlan) {
	for skillIndex := range plan.Skills {
		skill := &plan.Skills[skillIndex]
		if len(skill.Series) == 0 {
			continue
		}
		base := skill.Series[0]
		items := make([]domain.GeneratedSeries, 0, 3)
		if len(skill.Series) > 1 {
			for _, series := range skill.Series {
				series.Start = 1
				series.End = 1
				series.Steps = 1
				if !strings.Contains(series.Desc, "{need}") {
					series.Desc = "完成 {need} 次：" + series.Name
				}
				items = append(items, series)
			}
		} else {
			actions := base.Actions
			if len(actions) < 2 {
				actions = []string{base.Name, "复盘 " + base.Name}
			}
			for index, action := range actions {
				series := base
				series.ID = fmt.Sprintf("%s_item%d", base.ID, index+1)
				series.Name = action
				series.Desc = "完成 {need} 次：" + action
				series.Start = 1
				series.End = 1
				series.Steps = 1
				series.Object = action
				series.Actions = []string{action, "记录完成情况"}
				items = append(items, series)
				if len(items) == 3 {
					break
				}
			}
		}
		skill.Series = items
	}
}

func shapeLimit(plan *domain.GeneratedPlan, need string) {
	limit := limitFromNeed(need)
	for skillIndex := range plan.Skills {
		skill := &plan.Skills[skillIndex]
		if len(skill.Series) == 0 {
			continue
		}
		series := &skill.Series[0]
		series.Start = 1
		series.End = limit
		series.Steps = 1
		series.Desc = "控制在 {need} " + skill.Unit + "以内"
		series.Object = "今天的" + skill.Name + "额度"
		series.Method = "每次使用后记录，累计接近上限就停止"
		series.Actions = []string{"记录本次使用", "累计对比上限", "接近上限时停止"}
		series.Verify = fmt.Sprintf("当天累计不超过 %d %s", limit, skill.Unit)
		skill.Series = []domain.GeneratedSeries{*series}
	}
}

func shapeMulti(plan *domain.GeneratedPlan) {
	for skillIndex := range plan.Skills {
		skill := &plan.Skills[skillIndex]
		if len(skill.Series) != 1 {
			continue
		}
		base := skill.Series[0]
		second := base
		second.ID = base.ID + "_form2"
		second.Name = "形式 B"
		second.Desc = "完成 {need} " + skill.Unit + "（形式 B）"
		second.Object = skill.Name + "的另一种完成形式"
		second.Method = "换一种形式完成同样的目标"
		second.Actions = []string{"完成形式 A", "完成形式 B", "记录两种形式"}
		second.Verify = "两种形式各完成 1 次并记录"
		skill.Series = append(skill.Series, second)
	}
}

func limitFromNeed(need string) int {
	if match := limitAmountPattern.FindStringSubmatch(need); len(match) == 2 {
		if value, err := strconv.Atoi(match[1]); err == nil && value > 0 && value <= 100000 {
			return value
		}
	}
	return 28
}

func metricPromptRule(metric string) string {
	switch strings.ToLower(strings.TrimSpace(metric)) {
	case "exceed":
		return "类型规则：超过型。目标越高越好，使用 start→end 的累计阶段，steps 3-8；guide 写清对象、方法、每次步骤和完成标准。"
	case "limit":
		return "类型规则：限额型。目标是额度上限；每个二级清单只保留 1 个 series，start=1，end=28（需求里写了元数就按需求），steps=1，desc 必须写成“控制在 {need} 单位以内”；guide 写清记录、对比上限、接近上限停止的步骤。"
	case "completion":
		return "类型规则：单一完成型。目标是一次性事项；每个二级清单生成 2-4 个 series，每个 series 是一个具体事项，start=1，end=1，steps=1；actions 必须写清这件事具体怎么做。"
	case "multi":
		return "类型规则：多形式完成型。每个二级清单生成 2-4 个 series，每个 series 代表一种形式（如步行/骑行/跑步），start→end，steps 3-8；guide 分别写清每种形式怎么做。"
	default:
		return "类型规则：通用型。按可累计的 start→end 阶段设计，steps 3-8；guide 写清对象、方法、步骤和完成标准。"
	}
}

func periodLabel(period string) string {
	switch strings.ToLower(strings.TrimSpace(period)) {
	case "week":
		return "按周"
	case "month":
		return "按月"
	case "quarter":
		return "按季"
	default:
		return "按天"
	}
}

func metricLabel(metric string) string {
	switch strings.ToLower(strings.TrimSpace(metric)) {
	case "exceed":
		return "超过型"
	case "limit":
		return "限额型"
	case "completion":
		return "单一完成型"
	case "multi":
		return "多形式完成型"
	default:
		return "未指定"
	}
}
