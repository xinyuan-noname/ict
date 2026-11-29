package service

import (
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"

	"ict/server/internal/domain"
)

// 这些是演示用的“最低有效训练量”基准，不是医学或考试机构的标准。
// 目的不是替用户做决定，而是在生成目标明显偏低时给出一致、可解释的校准。
type difficultyBenchmark struct {
	minDaily float64
	maxDaily float64
}

var difficultyDaysPattern = regexp.MustCompile(`(\d+)\s*(个月|月|周|星期|天|日)`)
var difficultyAmountPattern = regexp.MustCompile(`(\d+)\s*(页|题|道|篇|章|个|次)`)

func benchmarkForSkill(skill domain.GeneratedSkill) (difficultyBenchmark, bool) {
	name := strings.TrimSpace(skill.Name)
	unit := strings.TrimSpace(skill.Unit)
	has := func(keys ...string) bool {
		for _, key := range keys {
			if strings.Contains(name, key) {
				return true
			}
		}
		return false
	}
	switch unit {
	case "题":
		if has("数学", "高数", "线代", "概率") {
			return difficultyBenchmark{minDaily: 6, maxDaily: 20}, true
		}
	case "篇":
		if has("英语", "阅读") {
			return difficultyBenchmark{minDaily: 2, maxDaily: 4}, true
		}
		if has("听力", "口语") {
			return difficultyBenchmark{minDaily: 1, maxDaily: 2}, true
		}
		if has("写作", "作文") {
			return difficultyBenchmark{minDaily: 1, maxDaily: 2}, true
		}
	case "个":
		if has("单词", "词汇", "英语") {
			return difficultyBenchmark{minDaily: 30, maxDaily: 60}, true
		}
	case "章":
		if has("政治") {
			return difficultyBenchmark{minDaily: 1, maxDaily: 2}, true
		}
	case "页":
		if has("阅读", "读书") {
			return difficultyBenchmark{minDaily: 10, maxDaily: 30}, true
		}
	case "次":
		if has("听力", "口语", "背", "读") {
			return difficultyBenchmark{minDaily: 1, maxDaily: 2}, true
		}
		if has("健身", "训练", "运动") {
			// 每周 3–5 次折算到每天。
			return difficultyBenchmark{minDaily: 0.5, maxDaily: 1}, true
		}
		if has("编程", "编码", "代码") {
			return difficultyBenchmark{minDaily: 1, maxDaily: 2}, true
		}
	}
	return difficultyBenchmark{}, false
}

func planDays(req PlanRequest) int {
	if req.Mode == "deadline" && strings.TrimSpace(req.Deadline) != "" {
		if deadline, err := time.Parse("2006-01-02", strings.TrimSpace(req.Deadline)); err == nil {
			now := time.Now().In(time.FixedZone("CST", 8*3600))
			today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
			days := int(deadline.Sub(today).Hours()/24) + 1
			if days < 7 {
				days = 7
			}
			if days > 365 {
				days = 365
			}
			return days
		}
	}
	if match := difficultyDaysPattern.FindStringSubmatch(req.Need); len(match) == 3 {
		value, _ := strconv.Atoi(match[1])
		switch match[2] {
		case "个月", "月":
			value *= 30
		case "周", "星期":
			value *= 7
		}
		if value >= 7 && value <= 365 {
			return value
		}
	}
	return 90
}

func dailyAmountFromNeed(need, unit string) float64 {
	for _, match := range difficultyAmountPattern.FindAllStringSubmatch(need, -1) {
		if len(match) != 3 {
			continue
		}
		matchedUnit := match[2]
		if matchedUnit == "道" {
			matchedUnit = "题"
		}
		if matchedUnit != unit {
			continue
		}
		value, _ := strconv.Atoi(match[1])
		if value > 0 && value <= 5000 {
			return float64(value)
		}
	}
	return 0
}

func difficultyFactor(answers []domain.PlanAnswer) float64 {
	factor := 1.0
	switch answerKey(answers, "time") {
	case "lt30":
		factor *= 0.5
	case "30to60":
		factor *= 0.8
	case "1to2h":
		factor *= 1.2
	case "gt2h":
		factor *= 1.5
	}
	switch answerKey(answers, "level") {
	case "starter":
		factor *= 0.7
	case "solid":
		factor *= 1.3
	}
	switch answerKey(answers, "pace") {
	case "sprint":
		factor *= 1.25
	case "flexible":
		factor *= 0.8
	}
	switch answerKey(answers, "intensity") {
	case "low":
		factor *= 1.4
	case "high":
		factor *= 0.65
	}
	if factor < 0.3 {
		factor = 0.3
	}
	if factor > 2.5 {
		factor = 2.5
	}
	return factor
}

// calibratePlanDifficulty 把明显偏低的第一条系列目标抬到基准线以上。
// 返回的说明会进入「难度校准」步骤，展示计算依据。
func calibratePlanDifficulty(plan *domain.GeneratedPlan, req PlanRequest) []string {
	if plan == nil || len(plan.Skills) == 0 || req.Metric == "limit" || req.Metric == "completion" {
		return nil
	}
	days := planDays(req)
	factor := difficultyFactor(req.Answers)
	details := make([]string, 0, len(plan.Skills))
	for index := range plan.Skills {
		skill := &plan.Skills[index]
		benchmark, ok := benchmarkForSkill(*skill)
		if !ok || len(skill.Series) == 0 || skill.Series[0].Steps <= 1 {
			continue
		}
		requiredDaily := benchmark.minDaily * factor
		source := fmt.Sprintf("基准 × %.1f 强度", factor)
		if explicit := dailyAmountFromNeed(req.Need, skill.Unit); explicit > 0 {
			requiredDaily = explicit
			source = "需求中的每日量"
		}
		if requiredDaily < 0.5 {
			requiredDaily = 0.5
		}
		if requiredDaily > benchmark.maxDaily*2 {
			requiredDaily = benchmark.maxDaily * 2
		}
		targetTotal := int(math.Round(requiredDaily * float64(days)))
		if targetTotal < 1 {
			targetTotal = 1
		}

		series := &skill.Series[0]
		if series.End >= targetTotal {
			details = append(details, fmt.Sprintf(
				"%s：按 %d 天、每天至少 %.1f %s（%s）估算，总目标约 %d %s；当前 %d %s 已达标。",
				skill.Name, days, requiredDaily, skill.Unit, source, targetTotal, skill.Unit, series.End, skill.Unit,
			))
			continue
		}
		oldEnd := series.End
		series.End = targetTotal
		if series.End <= series.Start {
			series.End = series.Start + 1
		}
		details = append(details, fmt.Sprintf(
			"%s：按 %d 天、每天至少 %.1f %s（%s）估算，原目标 %d 偏低，已校准到 %d %s。",
			skill.Name, days, requiredDaily, skill.Unit, source, oldEnd, series.End, skill.Unit,
		))
	}
	if len(details) == 0 {
		return nil
	}
	return details
}
