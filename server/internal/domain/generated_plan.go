package domain

import (
	"regexp"
	"strings"
)

// GeneratedPlan 是用户通过自然语言生成的清单。
// 一级标题即 Plan.Title；二级标题即 Skills[].Name。
type GeneratedPlan struct {
	Title       string           `json:"title"`
	Icon        string           `json:"icon"`
	Description string           `json:"description"`
	Skills      []GeneratedSkill `json:"skills"`
}

type GeneratedSkill struct {
	Name   string            `json:"name"`
	Icon   string            `json:"icon"`
	Unit   string            `json:"unit"`
	Series []GeneratedSeries `json:"series"`
}

// GeneratedSeries 只描述成就区间；具体阈值由客户端用同一套对数插值生成。
type GeneratedSeries struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Desc        string `json:"desc"`
	Icon        string `json:"icon"`
	Start       int    `json:"start"`
	End         int    `json:"end"`
	Steps       int    `json:"steps"`
	PointsStart int    `json:"pointsStart"`
	PointsEnd   int    `json:"pointsEnd"`
	// 执行说明：让清单不止有数量，还能说清对象、方法、步骤和完成标准。
	Object  string   `json:"object"`
	Method  string   `json:"method"`
	Actions []string `json:"actions"`
	Verify  string   `json:"verify"`
}

var generatedIDPattern = regexp.MustCompile(`^[a-z][a-z0-9_]{0,31}$`)

func ValidGeneratedID(s string) bool {
	return generatedIDPattern.MatchString(s)
}

func cleanGeneratedText(s string, maxRunes int) string {
	s = strings.TrimSpace(s)
	runes := []rune(s)
	if len(runes) > maxRunes {
		s = string(runes[:maxRunes])
	}
	return s
}

// NormalizeGeneratedPlan 清洗模型输出并做硬性约束；返回 false 时调用方应重试或报错。
func NormalizeGeneratedPlan(plan *GeneratedPlan) bool {
	if plan == nil {
		return false
	}
	plan.Title = cleanGeneratedText(plan.Title, 24)
	plan.Icon = cleanGeneratedText(plan.Icon, 8)
	plan.Description = cleanGeneratedText(plan.Description, 80)
	if plan.Title == "" {
		plan.Title = "我的清单"
	}
	if plan.Icon == "" {
		plan.Icon = "✨"
	}
	if len(plan.Skills) == 0 {
		return false
	}
	if len(plan.Skills) > 4 {
		plan.Skills = plan.Skills[:4]
	}
	seenSkill := map[string]bool{}
	for si := range plan.Skills {
		skill := &plan.Skills[si]
		skill.Name = cleanGeneratedText(skill.Name, 16)
		skill.Icon = cleanGeneratedText(skill.Icon, 8)
		skill.Unit = cleanGeneratedText(skill.Unit, 8)
		if skill.Name == "" {
			skill.Name = "技能 " + string(rune('1'+si))
		}
		if skill.Unit == "" {
			skill.Unit = "次"
		}
		if skill.Icon == "" {
			skill.Icon = "🎯"
		}
		if seenSkill[skill.Name] {
			skill.Name = skill.Name + " " + string(rune('1'+si))
		}
		seenSkill[skill.Name] = true
		if len(skill.Series) == 0 {
			skill.Series = []GeneratedSeries{{
				ID: "default_1", Name: skill.Name, Desc: "完成 {need} " + skill.Unit,
				Icon: skill.Icon, Start: 1, End: 20, Steps: 5, PointsStart: 20, PointsEnd: 60,
			}}
		}
		if len(skill.Series) > 4 {
			skill.Series = skill.Series[:4]
		}
		seenSeries := map[string]bool{}
		for xi := range skill.Series {
			series := &skill.Series[xi]
			series.ID = strings.ToLower(cleanGeneratedText(series.ID, 32))
			if !ValidGeneratedID(series.ID) {
				series.ID = "series_" + string(rune('1'+si)) + "_" + string(rune('1'+xi))
			}
			for seenSeries[series.ID] {
				series.ID = series.ID + "_" + string(rune('1'+xi))
			}
			seenSeries[series.ID] = true
			series.Name = cleanGeneratedText(series.Name, 24)
			series.Desc = cleanGeneratedText(series.Desc, 60)
			series.Icon = cleanGeneratedText(series.Icon, 8)
			if series.Name == "" {
				series.Name = skill.Name
			}
			if series.Icon == "" {
				series.Icon = skill.Icon
			}
			if series.Start < 1 {
				series.Start = 1
			}
			if series.End <= series.Start {
				series.End = series.Start + 10
			}
			if series.Steps < 3 {
				series.Steps = 3
			}
			if series.Steps > 8 {
				series.Steps = 8
			}
			if series.PointsStart <= 0 {
				series.PointsStart = 20
			}
			if series.PointsEnd <= series.PointsStart {
				series.PointsEnd = series.PointsStart + (series.Steps-1)*10
			}
			if !strings.Contains(series.Desc, "{need}") {
				if series.Desc == "" {
					series.Desc = "完成 {need} " + skill.Unit
				} else {
					series.Desc += " 达到 {need} " + skill.Unit
				}
			}
			normalizeSeriesGuide(series, skill)
		}
	}
	return true
}

type seriesGuide struct {
	Object  string
	Method  string
	Actions []string
	Verify  string
}

// normalizeSeriesGuide 保证每条系列都有对象、方法、步骤和完成标准。
// 模型漏写时用具体科目的默认说明兜底，避免预览只剩一个数字。
func normalizeSeriesGuide(series *GeneratedSeries, skill *GeneratedSkill) {
	fallback := guideForSkill(skill.Name, skill.Unit)
	series.Object = cleanGeneratedText(series.Object, 60)
	series.Method = cleanGeneratedText(series.Method, 100)
	series.Verify = cleanGeneratedText(series.Verify, 80)
	if series.Object == "" {
		series.Object = fallback.Object
	}
	if series.Method == "" {
		series.Method = fallback.Method
	}
	if series.Verify == "" {
		series.Verify = fallback.Verify
	}
	actions := make([]string, 0, 4)
	for _, action := range series.Actions {
		action = cleanGeneratedText(action, 50)
		if action == "" {
			continue
		}
		actions = append(actions, action)
		if len(actions) == 4 {
			break
		}
	}
	if len(actions) == 0 {
		actions = append(actions, fallback.Actions...)
	}
	if len(actions) == 1 {
		actions = append(actions, "复盘并记录 1 条")
	}
	series.Actions = actions
}

func guideForSkill(skillName, unit string) seriesGuide {
	has := func(keys ...string) bool {
		for _, key := range keys {
			if strings.Contains(skillName, key) {
				return true
			}
		}
		return false
	}
	switch {
	case has("数学", "高数", "线代", "概率"):
		return seriesGuide{
			Object:  "高数 / 线代 / 概率中的基础题与真题",
			Method:  "先看知识点与例题，再限时做题，最后订正错题",
			Actions: []string{"复习 1 个知识点", "做 6 道题", "订正 2 道错题并记入错题本"},
			Verify:  "能独立复述知识点，并做对 5/6 道题",
		}
	case has("政治"):
		return seriesGuide{
			Object:  "马原 / 毛中特 / 史纲 / 思修章节",
			Method:  "先看章节框架，再做选择题，最后记录易错点",
			Actions: []string{"看 1 章框架", "做 10 道选择题", "记录 3 个易错点"},
			Verify:  "章节选择题正确率达到 70%",
		}
	case has("听力", "口语"):
		return seriesGuide{
			Object:  "听力真题 / 口语话题",
			Method:  "先听或说一遍，再对照材料复述",
			Actions: []string{"听/说 1 段", "复述 1 分钟", "记录 3 个表达"},
			Verify:  "能复述主要内容并说出 3 个新表达",
		}
	case has("阅读", "读书"):
		return seriesGuide{
			Object:  "考研英语阅读真题与长难句",
			Method:  "先精读一篇，再分析错题和长难句",
			Actions: []string{"精读 1 篇", "标出 3 个长难句", "整理 5 个生词"},
			Verify:  "能复述文章主旨，并说清 3 个长难句结构",
		}
	case has("单词", "词汇"):
		return seriesGuide{
			Object:  "考研核心词汇",
			Method:  "先过一遍，再遮中文回忆，最后记错词",
			Actions: []string{"背 30 个新词", "复习 30 个旧词", "记录 5 个错词"},
			Verify:  "新词能认出 80%，错词能说出中文",
		}
	case has("写作", "作文"):
		return seriesGuide{
			Object:  "作文真题与模板",
			Method:  "先列提纲，再限时写作，最后修改",
			Actions: []string{"列 1 个提纲", "写 1 篇", "修改 3 处"},
			Verify:  "能在规定时间内写完并自查 3 处",
		}
	case has("健身", "训练", "运动", "减脂"):
		return seriesGuide{
			Object:  "训练动作与饮食记录",
			Method:  "先热身，再完成组数，最后拉伸和记录",
			Actions: []string{"热身 5 分钟", "完成 1 组训练", "记录饮食和感受"},
			Verify:  "完成计划组数并留下 1 条训练记录",
		}
	case has("编程", "编码", "代码"):
		return seriesGuide{
			Object:  "语法点 / 项目任务",
			Method:  "先看示例，再独立写，最后运行和复盘",
			Actions: []string{"看 1 个示例", "写 1 段代码", "运行并记录问题"},
			Verify:  "代码能运行，并能说出 1 个踩坑点",
		}
	case has("英语"):
		return seriesGuide{
			Object:  "考研英语词汇、阅读与写作",
			Method:  "先输入再输出，最后复盘",
			Actions: []string{"背 30 个单词", "精读 1 篇", "写 1 段输出"},
			Verify:  "能完成输入和输出各 1 次",
		}
	default:
		return seriesGuide{
			Object:  skillName + "相关练习",
			Method:  "先学后练再复盘",
			Actions: []string{"完成 1 次练习", "记录完成情况", "复盘 1 个问题"},
			Verify:  "能独立完成本阶段目标，并留下 1 条记录",
		}
	}
}
